import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Card, Stack, Typography, Button, Chip, MenuItem, TextField, Alert, Switch,
  FormControlLabel, Slider, ButtonBase, Tooltip, Divider, CircularProgress,
} from '@mui/material';
import {
  UploadFileOutlined as UploadIcon,
  Close as ClearIcon,
  PictureAsPdfOutlined as PdfIcon,
  CheckCircleOutline as OwnIcon,
  SubdirectoryArrowRight as InheritIcon,
} from '@mui/icons-material';
import {
  listPdfTemplatesApi, savePdfTemplateApi, samplePdfTemplateApi,
} from '../../api/pdfTemplateApi';
import { Segmented, SettingsSkeleton, UI } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';

/**
 * PDF design editor.
 *
 * Every PDF the system produces (record reports, change control, QMS
 * summaries and grid exports, management review) draws its logo, header,
 * footer, page numbers and watermark from one of these designs. "All
 * documents" (COMMON) is the default; any other area can have its own.
 * The preview on the right updates as you type; "Download sample PDF"
 * renders the real thing on the server without saving.
 */

const AREAS = [
  { key: 'COMMON',            label: 'All documents',     hint: 'Default for every PDF' },
  { key: 'CAPA',              label: 'CAPA',              hint: 'CAPA record reports' },
  { key: 'DEVIATION',         label: 'Deviation',         hint: 'Deviation record reports' },
  { key: 'INCIDENT',          label: 'Incident',          hint: 'Incident record reports' },
  { key: 'MARKET_COMPLAINT',  label: 'Market complaint',  hint: 'Complaint record reports' },
  { key: 'CHANGE_CONTROL',    label: 'Change control',    hint: 'Change control reports' },
  { key: 'DOCUMENTS',         label: 'Documents (DMS)',   hint: 'DMS documents' },
  { key: 'REPORTS',           label: 'Reports',           hint: 'Summary and list exports' },
  { key: 'MANAGEMENT_REVIEW', label: 'Management review', hint: 'Management review packs' },
];
const areaLabel = (k) => AREAS.find((a) => a.key === k)?.label || k;

const DEFAULTS = {
  coverTitle: 'QMS report', coverSubtitle: 'Confidential — internal use only', includeCover: false, enabled: true,
  logoData: null, logoPosition: 'HEADER_LEFT', logoHeight: 28,
  headerLeft: '{company}', headerCenter: '', headerRight: '{title}', headerRule: true,
  footerLeft: 'Generated via the QMS. Do not distribute.', footerCenter: 'Printed by {user} on {date}', footerRight: '', footerRule: true,
  pageNumberPosition: 'FOOTER_RIGHT', pageNumberFormat: 'Page {n} of {total}',
  watermarkType: 'USER_STAMP', watermarkText: '', watermarkOpacity: 18, watermarkAngle: 45,
  accentColor: '#1F4E79',
};
const FIELDS = Object.keys(DEFAULTS);
const pick = (r) => FIELDS.reduce((o, k) => ({ ...o, [k]: r?.[k] ?? DEFAULTS[k] }), {});

const TOKENS = [
  { token: '{company}', label: 'Company' },
  { token: '{title}',   label: 'Document title' },
  { token: '{record}',  label: 'Record no.' },
  { token: '{module}',  label: 'Area' },
  { token: '{date}',    label: 'Print date' },
  { token: '{user}',    label: 'Printed by' },
];
const DOC_TOKENS = [{ token: '{version}', label: 'Version' }, { token: '{effective}', label: 'Effective date' }];
const PAGE_FORMATS = ['Page {n} of {total}', 'Page {n}', '{n} / {total}', '{n}'];
const MAX_LOGO = 500 * 1024;

// ── Small layout pieces ──────────────────────────────────────────────────
const Section = ({ title, subtitle, children }) => (
  <Box sx={{ px: 2.5, py: 2.25, '& + &': { borderTop: `1px solid ${UI.hairline}` } }}>
    <Typography fontWeight={700} sx={{ fontSize: 15 }}>{title}</Typography>
    {subtitle && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>{subtitle}</Typography>}
    {children}
  </Box>
);
const Row = ({ label, children }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '110px minmax(0, 1fr)' }, gap: { xs: 0.5, xl: 2 }, alignItems: 'center', py: 0.75 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
  </Box>
);

// ── Live preview (an A4 page drawn in HTML) ──────────────────────────────
const fill = (s, t) => (s || '').replace(/\{(\w+)\}/g, (m, k) => (t[k] ?? m));

const Preview = ({ f, tokens, inheritedLogo }) => {
  const logo = f.logoData || inheritedLogo;
  const pos = f.logoPosition;
  const showLogo = logo && pos !== 'NONE';
  const page = (f.pageNumberFormat || '').replace('{n}', '1').replace('{total}', '3');
  const pn = f.pageNumberPosition;
  const slot = (text, withPage) => [fill(text, tokens), withPage ? page : ''].filter(Boolean).join('  ·  ');
  const scale = 0.62;          // px per pt (A4 = 595 × 842 pt)
  const logoH = Math.round(f.logoHeight * scale);
  const ell = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 };
  const headCentre = (showLogo && pos === 'HEADER_CENTER') || !!(f.headerCenter || '').trim();
  const footCentre = !!(f.footerCenter || '').trim() || pn === 'FOOTER_CENTER';

  return (
    <Box sx={{ position: 'relative', width: '100%', aspectRatio: '595 / 842', bgcolor: '#fff', overflow: 'hidden',
               borderRadius: 1, boxShadow: '0 1px 3px rgba(16,24,40,.12), 0 8px 24px rgba(16,24,40,.08)',
               fontFamily: 'Helvetica, Arial, sans-serif', color: '#5a5a5a' }}>
      {/* Watermark */}
      {f.watermarkType !== 'NONE' && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                   pointerEvents: 'none', opacity: f.watermarkOpacity / 100 }}>
          <Box sx={{ transform: `rotate(-${f.watermarkAngle}deg)`, textAlign: 'center', color: '#969696', fontWeight: 700 }}>
            {f.watermarkType === 'USER_STAMP' && (<>
              <Box sx={{ fontSize: 26 }}>{tokens.username}</Box>
              <Box sx={{ fontSize: 13 }}>{tokens.stamp}</Box>
            </>)}
            {f.watermarkType === 'TEXT' && <Box sx={{ fontSize: 30, whiteSpace: 'nowrap' }}>{fill(f.watermarkText, tokens) || 'Watermark text'}</Box>}
            {f.watermarkType === 'LOGO' && (logo
              ? <Box component="img" src={logo} alt="" sx={{ width: 170, maxHeight: 170, objectFit: 'contain' }} />
              : <Box sx={{ fontSize: 13 }}>Upload a logo to use it as a watermark</Box>)}
          </Box>
        </Box>
      )}

      {/* Header */}
      <Box sx={{ position: 'absolute', top: 8, left: 18, right: 18 }}>
        <Box sx={{ display: 'grid', alignItems: 'center', columnGap: 1, minHeight: Math.max(logoH, 12), fontSize: 7,
                   gridTemplateColumns: headCentre ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
            {showLogo && pos === 'HEADER_LEFT' && <Box component="img" src={logo} alt="" sx={{ height: logoH, flexShrink: 0 }} />}
            <Box sx={{ ...ell, fontWeight: 700 }}>{fill(f.headerLeft, tokens)}</Box>
          </Box>
          {headCentre && (
            <Box sx={{ ...ell, fontWeight: 700, textAlign: 'center', display: 'flex', justifyContent: 'center' }}>
              {showLogo && pos === 'HEADER_CENTER'
                ? <Box component="img" src={logo} alt="" sx={{ height: logoH, display: 'block' }} />
                : fill(f.headerCenter, tokens)}
            </Box>
          )}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, minWidth: 0 }}>
            <Box sx={{ ...ell, textAlign: 'right' }}>{slot(f.headerRight, pn === 'HEADER_RIGHT')}</Box>
            {showLogo && pos === 'HEADER_RIGHT' && <Box component="img" src={logo} alt="" sx={{ height: logoH, flexShrink: 0 }} />}
          </Box>
        </Box>
        {f.headerRule && <Box sx={{ mt: 0.5, borderTop: `1px solid ${f.accentColor}` }} />}
      </Box>

      {/* Body placeholder */}
      <Box sx={{ position: 'absolute', top: Math.max(logoH, 12) + 26, left: 18, right: 18 }}>
        <Box sx={{ fontSize: 11, fontWeight: 700, color: '#222', mb: 0.75 }}>{tokens.title}</Box>
        {[92, 80, 86, 60].map((w, i) => <Box key={i} sx={{ height: 4, width: `${w}%`, bgcolor: '#e9ecf1', borderRadius: 1, mb: 0.6 }} />)}
        <Box sx={{ mt: 1.5, height: 9, bgcolor: f.accentColor, borderRadius: 0.5 }} />
        {Array.from({ length: 9 }).map((_, i) => (
          <Box key={i} sx={{ display: 'flex', gap: 1, py: 0.55, borderBottom: '1px solid #eef0f3' }}>
            {[18, 40, 16, 16].map((w, j) => <Box key={j} sx={{ height: 4, width: `${w}%`, bgcolor: '#eef0f4', borderRadius: 1 }} />)}
          </Box>
        ))}
      </Box>

      {/* Footer */}
      <Box sx={{ position: 'absolute', bottom: 8, left: 18, right: 18, fontSize: 6.5 }}>
        {f.footerRule && <Box sx={{ mb: 0.5, borderTop: `1px solid ${f.accentColor}` }} />}
        <Box sx={{ display: 'grid', columnGap: 1, minHeight: 10,
                   gridTemplateColumns: footCentre ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))' }}>
          <Box sx={ell}>{slot(f.footerLeft, pn === 'FOOTER_LEFT')}</Box>
          {footCentre && <Box sx={{ ...ell, textAlign: 'center' }}>{slot(f.footerCenter, pn === 'FOOTER_CENTER')}</Box>}
          <Box sx={{ ...ell, textAlign: 'right' }}>{slot(f.footerRight, pn === 'FOOTER_RIGHT')}</Box>
        </Box>
      </Box>
    </Box>
  );
};

// ── Main tab ─────────────────────────────────────────────────────────────
const AdminPdfTemplateTab = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [area, setArea] = useState('COMMON');
  const [form, setForm] = useState(pick(null));
  const [saved, setSaved] = useState(pick(null));
  const [busy, setBusy] = useState(null);       // 'save' | 'sample' | 'reset'
  const lastField = useRef('headerLeft');
  const fileRef = useRef(null);
  const previewCol = useRef(null);
  const previewBox = useRef(null);

  // Keep the preview in view while the form scrolls. (CSS sticky can't be
  // used: the layout's <main> has overflow:auto but the window scrolls.)
  useEffect(() => {
    const onScroll = () => {
      const col = previewCol.current, box = previewBox.current;
      if (!col || !box) return;
      if (window.innerWidth < 900) { box.style.transform = ''; return; }
      const r = col.getBoundingClientRect();
      const offset = Math.max(0, Math.min(88 - r.top, r.height - box.offsetHeight));
      box.style.transform = offset ? `translateY(${offset}px)` : '';
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
  }, [loading]);

  const byModule = useMemo(() => Object.fromEntries(rows.map((r) => [r.module, r])), [rows]);
  const own = byModule[area];
  const common = byModule.COMMON;
  const inheritedLogo = area !== 'COMMON' ? common?.logoData : null;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listPdfTemplatesApi();
      setRows(data?.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load the PDF designs.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // When the area (or the data) changes, start from its own design, else the default one.
  useEffect(() => {
    const base = pick(byModule[area] || byModule.COMMON);
    if (!byModule[area] && area !== 'COMMON') base.logoData = null;   // inherit, don't copy
    setForm(base); setSaved(base);
  }, [area, byModule]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const txt = (k) => ({
    value: form[k] || '',
    onChange: (e) => set(k)(e.target.value),
    onFocus: () => { lastField.current = k; },
    size: 'small', fullWidth: true,
  });
  const insertToken = (t) => {
    const k = lastField.current;
    setForm((f) => ({ ...f, [k]: `${f[k] || ''}${f[k] ? ' ' : ''}${t}` }));
  };

  const tokens = useMemo(() => {
    const now = new Date();
    return {
      company: 'Your company', module: areaLabel(area),
      title: area === 'COMMON' ? 'CAPA report' : area === 'DOCUMENTS' ? 'Cleaning of the mixing room' : `${areaLabel(area)} report`,
      record: area === 'DOCUMENTS' ? 'DOC-SOP-0001 v1.0' : 'CAPA-2026-0001', version: '1.0', effective: '1 Mar 2026',
      date: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-'),
      user: user?.name || user?.fullName || user?.username || 'Current user',
      username: user?.username || 'username',
      stamp: now.toISOString().slice(0, 19).replace('T', ' '),
    };
  }, [area, user]);

  const onLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) { setError('The logo must be a PNG or JPEG image.'); return; }
    if (file.size > MAX_LOGO) { setError('The logo must be smaller than 500 KB.'); return; }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({
      ...f, logoData: reader.result, logoPosition: f.logoPosition === 'NONE' ? 'HEADER_LEFT' : f.logoPosition,
    }));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setBusy('save'); setError(null); setNotice(null);
    try {
      await savePdfTemplateApi({ ...form, module: area });
      await load();
      setNotice(`Saved. The next ${area === 'COMMON' ? '' : `${areaLabel(area)} `}PDF will use this design.`);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save the design.');
    } finally { setBusy(null); }
  };

  const sample = async () => {
    setBusy('sample'); setError(null);
    try {
      const res = await samplePdfTemplateApi({ ...form, module: area });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      let msg = 'Could not build the sample.';
      try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch { /* keep default */ }
      setError(msg);
    } finally { setBusy(null); }
  };

  // An area's own design is never deleted: it is switched off (the default design then applies)
  // and can be switched back on with "Use this design".
  const toggleOwn = async () => {
    if (!own) return;
    const turnOff = !!own.enabled;
    if (turnOff && !window.confirm(`${areaLabel(area)} PDFs will use the "All documents" design. This design is kept and can be turned back on. Continue?`)) return;
    setBusy('reset'); setError(null);
    try {
      await savePdfTemplateApi({ ...pick(own), module: area, enabled: !turnOff });
      await load();
      setNotice(turnOff ? `${areaLabel(area)} now uses the "All documents" design.` : `${areaLabel(area)} uses its own design again.`);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not change the design.');
    } finally { setBusy(null); }
  };

  const pickArea = (k) => {
    if (k === area) return;
    if (dirty && !window.confirm('Discard your unsaved changes?')) return;
    setNotice(null); setError(null); setArea(k);
  };

  if (loading && rows.length === 0) return <SettingsSkeleton sections={2} rows={4} />;

  return (
    <Box>
      {/* Areas */}
      <Card sx={{ p: 1, mb: 2.5 }}>
        <Typography variant="overline" color="text.secondary" sx={{ px: 1.25, display: 'block' }}>Design for</Typography>
        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {AREAS.map((a) => {
            const r = byModule[a.key];
            const sel = a.key === area;
            const status = a.key === 'COMMON' ? 'Default for all'
              : r ? (r.enabled ? 'Own design' : 'Turned off') : 'Uses default';
            return (
              <ButtonBase key={a.key} onClick={() => pickArea(a.key)} aria-pressed={sel}
                          sx={{ textAlign: 'left', justifyContent: 'flex-start', borderRadius: 1.5, px: 1.25, py: 0.9,
                                border: '1px solid', borderColor: sel ? 'primary.main' : 'transparent',
                                bgcolor: sel ? 'rgba(46,95,184,.06)' : 'transparent', '&:hover': { bgcolor: sel ? 'rgba(46,95,184,.08)' : 'action.hover' } }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={sel ? 700 : 600} noWrap>{a.label}</Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: 'text.secondary' }}>
                    {r && a.key !== 'COMMON' ? <OwnIcon sx={{ fontSize: 13, color: r.enabled ? 'success.main' : 'text.disabled' }} />
                      : a.key !== 'COMMON' ? <InheritIcon sx={{ fontSize: 13 }} /> : null}
                    <Typography variant="caption" noWrap>{status}</Typography>
                  </Stack>
                </Box>
              </ButtonBase>
            );
          })}
        </Box>
      </Card>

      <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start',
                 gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 280px', xl: 'minmax(0, 1fr) 360px' } }}>

        {/* Editor */}
        <Card>
          <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, borderBottom: `1px solid ${UI.hairline}` }}>
            <Typography variant="h6">{areaLabel(area)}</Typography>
            <Typography variant="body2" color="text.secondary">
              {area === 'COMMON'
                ? 'The default look of every PDF: record reports, change control, summary and list exports, and management review packs. Other areas use this unless they have their own design.'
                : own
                  ? `${AREAS.find((a) => a.key === area)?.hint} use this design.`
                  : `${AREAS.find((a) => a.key === area)?.hint} use the "All documents" design. Change anything below and save to give them their own.`}
            </Typography>
            {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mt: 1.5 }}>{error}</Alert>}
            {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mt: 1.5 }}>{notice}</Alert>}
          </Box>

          <Section title="Logo" subtitle={area === 'COMMON'
            ? 'Shown in the page header. PNG or JPEG, under 500 KB. A wide logo with a transparent background works best.'
            : 'Leave empty to use the logo from "All documents".'}>
            <Row label="Image">
              <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                <Box sx={{ width: 120, height: 48, border: `1px dashed ${UI.hairline}`, borderRadius: 1, display: 'flex',
                           alignItems: 'center', justifyContent: 'center', bgcolor: '#FAFBFC', overflow: 'hidden' }}>
                  {form.logoData || inheritedLogo
                    ? <Box component="img" src={form.logoData || inheritedLogo} alt="Logo" sx={{ maxWidth: '100%', maxHeight: '100%', opacity: form.logoData ? 1 : 0.55 }} />
                    : <Typography variant="caption" color="text.disabled">No logo</Typography>}
                </Box>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={onLogo} />
                <Button size="small" variant="outlined" startIcon={<UploadIcon />} onClick={() => fileRef.current?.click()}>
                  {form.logoData ? 'Replace' : 'Upload'}
                </Button>
                {form.logoData && (
                  <Button size="small" color="error" startIcon={<ClearIcon />} onClick={() => set('logoData')(null)}>Clear</Button>
                )}
                {!form.logoData && inheritedLogo && <Typography variant="caption" color="text.secondary">Using the default logo</Typography>}
              </Stack>
            </Row>
            <Row label="Position">
              <Segmented size="sm" value={form.logoPosition} onChange={set('logoPosition')} ariaLabel="Logo position"
                options={[{ value: 'NONE', label: 'Hidden' }, { value: 'HEADER_LEFT', label: 'Left' },
                          { value: 'HEADER_CENTER', label: 'Centre' }, { value: 'HEADER_RIGHT', label: 'Right' }]} />
            </Row>
            <Row label="Size">
              <Slider size="small" min={12} max={48} value={form.logoHeight} onChange={(_, v) => set('logoHeight')(v)}
                      valueLabelDisplay="auto" valueLabelFormat={(v) => `${v} pt`} sx={{ maxWidth: 260 }}
                      disabled={form.logoPosition === 'NONE'} />
            </Row>
          </Section>

          <Section title="Header" subtitle="Text across the top of every page. Click a field, then a tag below to insert live values.">
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
              <TextField label="Left" {...txt('headerLeft')} />
              <TextField label="Centre" {...txt('headerCenter')} disabled={form.logoPosition === 'HEADER_CENTER' && !!(form.logoData || inheritedLogo)}
                         helperText={form.logoPosition === 'HEADER_CENTER' && (form.logoData || inheritedLogo) ? 'The logo is here' : ' '} />
              <TextField label="Right" {...txt('headerRight')} />
            </Box>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
              {(area === 'DOCUMENTS' ? [...TOKENS, ...DOC_TOKENS] : TOKENS).map((t) => (
                <Tooltip key={t.token} title={`Insert ${t.token}`}>
                  <Chip size="small" variant="outlined" label={t.label} onClick={() => insertToken(t.token)} />
                </Tooltip>
              ))}
            </Stack>
            <Row label="Header line">
              <Stack direction="row" spacing={2} alignItems="center">
                <Switch checked={form.headerRule} onChange={(e) => set('headerRule')(e.target.checked)} />
                <Stack direction="row" spacing={1} alignItems="center">
                  <Box component="input" type="color" value={form.accentColor} onChange={(e) => set('accentColor')(e.target.value.toUpperCase())}
                       sx={{ width: 32, height: 26, p: 0, border: `1px solid ${UI.hairline}`, borderRadius: 1, cursor: 'pointer', bgcolor: 'transparent' }} />
                  <Typography variant="caption" color="text.secondary">Line colour (header and footer)</Typography>
                </Stack>
              </Stack>
            </Row>
          </Section>

          <Section title="Footer" subtitle="Text across the bottom of every page.">
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
              <TextField label="Left" {...txt('footerLeft')} />
              <TextField label="Centre" {...txt('footerCenter')} />
              <TextField label="Right" {...txt('footerRight')} />
            </Box>
            <Row label="Footer line">
              <Switch checked={form.footerRule} onChange={(e) => set('footerRule')(e.target.checked)} />
            </Row>
          </Section>

          <Section title="Page numbers">
            <Row label="Show">
              <TextField select size="small" value={form.pageNumberPosition} onChange={(e) => set('pageNumberPosition')(e.target.value)}
                         sx={{ minWidth: 200 }} inputProps={{ 'aria-label': 'Page number position' }}>
                {[['NONE', 'Off'], ['FOOTER_LEFT', 'Footer, left'], ['FOOTER_CENTER', 'Footer, centre'],
                  ['FOOTER_RIGHT', 'Footer, right'], ['HEADER_RIGHT', 'Header, right']].map(([v, l]) => (
                  <MenuItem key={v} value={v}>{l}</MenuItem>
                ))}
              </TextField>
            </Row>
            <Row label="Format">
              <TextField select size="small" value={form.pageNumberFormat} onChange={(e) => set('pageNumberFormat')(e.target.value)}
                         disabled={form.pageNumberPosition === 'NONE'} sx={{ minWidth: 200 }}>
                {PAGE_FORMATS.map((p) => (
                  <MenuItem key={p} value={p}>{p.replace('{n}', '2').replace('{total}', '5')}</MenuItem>
                ))}
              </TextField>
            </Row>
          </Section>

          {area === 'DOCUMENTS' ? (
            <Section title="Where it is used">
              <Typography variant="body2" color="text.secondary">
                On the approval page and on every page of documents written in the app. Uploaded PDF files get it on every page when their type says so
                (Admin, Documents, Types). Stamps such as UNCONTROLLED COPY are always added on top, so there is no watermark here.
              </Typography>
            </Section>
          ) : (<>
          <Section title="Watermark" subtitle="Drawn faintly behind the content of every page.">
            <Row label="Type">
              <Segmented size="sm" value={form.watermarkType} onChange={set('watermarkType')} ariaLabel="Watermark type"
                options={[{ value: 'NONE', label: 'None' }, { value: 'USER_STAMP', label: 'Name & time' },
                          { value: 'TEXT', label: 'Text' }, { value: 'LOGO', label: 'Logo' }]} />
            </Row>
            {form.watermarkType === 'USER_STAMP' && (
              <Typography variant="caption" color="text.secondary" component="div" sx={{ ml: { xl: '126px' } }}>
                The username of the person who printed the PDF and the time, so a copy can be traced back.
              </Typography>
            )}
            {form.watermarkType === 'TEXT' && (
              <Row label="Text">
                <TextField {...txt('watermarkText')} placeholder="e.g. CONFIDENTIAL or CONTROLLED COPY" inputProps={{ maxLength: 120 }} />
              </Row>
            )}
            {form.watermarkType === 'LOGO' && !(form.logoData || inheritedLogo) && (
              <Alert severity="info" sx={{ my: 1 }}>Upload a logo above to use it as the watermark.</Alert>
            )}
            {form.watermarkType !== 'NONE' && (<>
              <Row label="Strength">
                <Slider size="small" min={5} max={60} value={form.watermarkOpacity} onChange={(_, v) => set('watermarkOpacity')(v)}
                        valueLabelDisplay="auto" valueLabelFormat={(v) => `${v}%`} sx={{ maxWidth: 260 }} />
              </Row>
              <Row label="Angle">
                <Segmented size="sm" value={form.watermarkAngle} onChange={set('watermarkAngle')} ariaLabel="Watermark angle"
                  options={[{ value: 45, label: 'Diagonal' }, { value: 0, label: 'Flat' }]} />
              </Row>
            </>)}
          </Section>

          <Section title="Cover page" subtitle="An optional first page with a large title. Used by summary exports.">
            <FormControlLabel control={<Switch checked={form.includeCover} onChange={(e) => set('includeCover')(e.target.checked)} />}
                              label="Add a cover page" />
            {form.includeCover && (
              <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, mt: 1 }}>
                <TextField label="Title" {...txt('coverTitle')} />
                <TextField label="Subtitle" {...txt('coverSubtitle')} />
              </Box>
            )}
          </Section>

          </>)}

          {area !== 'COMMON' && own && (
            <Section title="Use this design">
              <FormControlLabel control={<Switch checked={form.enabled} onChange={(e) => set('enabled')(e.target.checked)} />}
                                label={form.enabled ? `${areaLabel(area)} PDFs use this design` : 'Turned off: the "All documents" design is used'} />
            </Section>
          )}

          <Divider />
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2.5, py: 1.75 }}>
            <Button variant="contained" onClick={save} disabled={busy != null || (!dirty && !!(own || area === 'COMMON'))}>
              {busy === 'save' ? 'Saving…' : own || area === 'COMMON' ? 'Save changes' : 'Save as own design'}
            </Button>
            <Button variant="outlined" startIcon={busy === 'sample' ? <CircularProgress size={14} /> : <PdfIcon />}
                    onClick={sample} disabled={busy != null}>
              Download sample PDF
            </Button>
            {dirty && <Button onClick={() => setForm(saved)} disabled={busy != null}>Discard changes</Button>}
            <Box sx={{ flex: 1 }} />
            {own && area !== 'COMMON' && (
              <Button color={own.enabled ? 'error' : 'success'} onClick={toggleOwn} disabled={busy != null || dirty}>
                {own.enabled ? 'Disable this design' : 'Enable this design'}
              </Button>
            )}
          </Stack>
        </Card>

        {/* Preview */}
        <Box ref={previewCol} sx={{ alignSelf: 'stretch' }}>
        <Box ref={previewBox} sx={{ willChange: { md: 'transform' } }}>
          <Typography variant="overline" color="text.secondary">Preview{dirty ? ' · unsaved' : ''}</Typography>
          <Box sx={{ maxWidth: { xs: 300, md: 'none' }, mx: { xs: 'auto', md: 0 } }}>
            <Preview f={area === 'DOCUMENTS' ? { ...form, watermarkType: 'NONE' } : form} tokens={tokens} inheritedLogo={inheritedLogo} />
          </Box>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
            Page 1 of 3 with sample values. "Download sample PDF" shows the real output.
          </Typography>
        </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default AdminPdfTemplateTab;
