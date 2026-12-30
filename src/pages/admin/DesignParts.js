import React, { useEffect, useRef } from 'react';
import { Box, Chip, MenuItem, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { UI } from '../../components/ui';

/** Layout shared by the pages that set how PDFs look: settings on the left, a page on the right. */
export const Section = ({ title, subtitle, children }) => (
  <Box sx={{ px: 2.5, py: 2.25, '& + &': { borderTop: `1px solid ${UI.hairline}` } }}>
    <Typography fontWeight={700} sx={{ fontSize: 15 }}>{title}</Typography>
    {subtitle && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>{subtitle}</Typography>}
    {children}
  </Box>
);

export const Row = ({ label, children }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '110px minmax(0, 1fr)' }, gap: { xs: 0.5, xl: 2 }, alignItems: 'center', py: 0.75 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
  </Box>
);

export const DesignGrid = ({ children }) => (
  <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start',
             gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 280px', xl: 'minmax(0, 1fr) 360px' } }}>{children}</Box>
);

/** Keeps the preview in view while the form scrolls. (CSS sticky can't be
 *  used: the layout's <main> has overflow:auto but the window scrolls.) */
export const PreviewColumn = ({ unsaved, note, children }) => {
  const column = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    const onScroll = () => {
      const col = column.current, el = box.current;
      if (!col || !el) return;
      if (window.innerWidth < 900) { el.style.transform = ''; return; }
      const r = col.getBoundingClientRect();
      const offset = Math.max(0, Math.min(88 - r.top, r.height - el.offsetHeight));
      el.style.transform = offset ? `translateY(${offset}px)` : '';
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <Box ref={column} sx={{ alignSelf: 'stretch' }}>
      <Box ref={box} sx={{ willChange: { md: 'transform' } }}>
        <Typography variant="overline" color="text.secondary">Preview{unsaved ? ' · unsaved' : ''}</Typography>
        <Box sx={{ maxWidth: { xs: 300, md: 'none' }, mx: { xs: 'auto', md: 0 } }}>{children}</Box>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>{note}</Typography>
      </Box>
    </Box>
  );
};

/** Live values that a header or footer text can hold. */
export const TAGS = [
  { token: '{company}', label: 'Company' },
  { token: '{title}',   label: 'Document title' },
  { token: '{record}',  label: 'Record no.' },
  { token: '{module}',  label: 'Area' },
  { token: '{date}',    label: 'Print date' },
  { token: '{user}',    label: 'Printed by' },
];
const PAGE_FORMATS = ['Page {n} of {total}', 'Page {n}', '{n} / {total}', '{n}'];

/** Props for the text fields of a design, and a way to put a tag into the one that was used last. */
export const useTextFields = (form, setForm) => {
  const last = useRef('headerLeft');
  return {
    txt: (k) => ({
      value: form[k] || '',
      onChange: (e) => { const { value } = e.target; setForm((f) => ({ ...f, [k]: value })); },
      onFocus: () => { last.current = k; },
      size: 'small', fullWidth: true,
    }),
    insertTag: (t) => {
      const k = last.current;
      setForm((f) => ({ ...f, [k]: `${f[k] || ''}${f[k] ? ' ' : ''}${t}` }));
    },
  };
};

/** Header, footer and page numbers of a design. */
export const FrameFields = ({ form, set, txt, insertTag, tags, logoInCentre, disabled = false }) => (
  <>
      <Section title="Header" subtitle="Text across the top of every page. Click a field, then a tag below to insert live values.">
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
          <TextField label="Left" {...txt('headerLeft')} disabled={disabled} />
          <TextField label="Centre" {...txt('headerCenter')} disabled={disabled || logoInCentre}
                     helperText={logoInCentre ? 'The logo is here' : ' '} />
          <TextField label="Right" {...txt('headerRight')} disabled={disabled} />
        </Box>
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
          {tags.map((t) => (
            <Tooltip key={t.token} title={`Insert ${t.token}`}>
              <Chip size="small" variant="outlined" label={t.label} disabled={disabled} onClick={() => insertTag(t.token)} />
            </Tooltip>
          ))}
        </Stack>
        <Row label="Header line">
          <Stack direction="row" spacing={2} alignItems="center">
            <Switch disabled={disabled} checked={form.headerRule} onChange={(e) => set('headerRule')(e.target.checked)} />
            <Stack direction="row" spacing={1} alignItems="center">
              <Box component="input" type="color" disabled={disabled} aria-label="Line colour" value={form.accentColor} onChange={(e) => set('accentColor')(e.target.value.toUpperCase())}
                   sx={{ width: 32, height: 26, p: 0, border: `1px solid ${UI.hairline}`, borderRadius: 1, cursor: 'pointer', bgcolor: 'transparent' }} />
              <Typography variant="caption" color="text.secondary">Line colour (header and footer)</Typography>
            </Stack>
          </Stack>
        </Row>
      </Section>

      <Section title="Footer" subtitle="Text across the bottom of every page.">
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
          <TextField label="Left" {...txt('footerLeft')} disabled={disabled} />
          <TextField label="Centre" {...txt('footerCenter')} disabled={disabled} />
          <TextField label="Right" {...txt('footerRight')} disabled={disabled} />
        </Box>
        <Row label="Footer line">
          <Switch disabled={disabled} checked={form.footerRule} onChange={(e) => set('footerRule')(e.target.checked)} />
        </Row>
      </Section>

      <Section title="Page numbers">
        <Row label="Show">
          <TextField select size="small" value={form.pageNumberPosition} onChange={(e) => set('pageNumberPosition')(e.target.value)}
                     sx={{ minWidth: 200 }} disabled={disabled} inputProps={{ 'aria-label': 'Page number position' }}>
            {[['NONE', 'Off'], ['FOOTER_LEFT', 'Footer, left'], ['FOOTER_CENTER', 'Footer, centre'],
              ['FOOTER_RIGHT', 'Footer, right'], ['HEADER_RIGHT', 'Header, right']].map(([v, l]) => (
              <MenuItem key={v} value={v}>{l}</MenuItem>
            ))}
          </TextField>
        </Row>
        <Row label="Format">
          <TextField select size="small" value={form.pageNumberFormat} onChange={(e) => set('pageNumberFormat')(e.target.value)}
                     disabled={disabled || form.pageNumberPosition === 'NONE'} sx={{ minWidth: 200 }}>
            {PAGE_FORMATS.map((p) => (
              <MenuItem key={p} value={p}>{p.replace('{n}', '2').replace('{total}', '5')}</MenuItem>
            ))}
          </TextField>
        </Row>
      </Section>
  </>
);
