import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Card, Checkbox, Chip, CircularProgress, Divider, FormControlLabel, Slider, Stack, TextField, Typography } from '@mui/material';
import { Close as ClearIcon, PictureAsPdfOutlined as PdfIcon, UploadFileOutlined as UploadIcon } from '@mui/icons-material';
import { getDmsSettingsApi, getStampSampleApi, saveDmsSettingsApi } from '../../api/dmsApi';
import { Segmented, SettingsSkeleton, UI } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';
import { ACCESS_LEVELS } from '../dms/UploadDocumentDialog';
import { blobErrorMessage } from '../../utils/helpers';
import { useDocTypes } from '../dms/docTypes';
import { DesignGrid, PreviewColumn, Row, Section } from './DesignParts';
import StampPreview from './StampPreview';

const TAGS = [['{record}', 'Document no.'], ['{version}', 'Version'], ['{title}', 'Title'], ['{user}', 'User'], ['{date}', 'Date']];
const NOTES = {
  download: 'An effective document that someone reads, prints or downloads.',
  copy: 'A numbered copy that was issued to someone.',
  draft: 'A draft, or a document in review. The stamp picture is left out, so that a draft never looks approved.',
};

const Percent = ({ label, value, onChange, min }) => (
  <Slider size="small" min={min} max={60} value={value} aria-label={label} onChange={(_, v) => onChange(v)}
          valueLabelDisplay="auto" valueLabelFormat={(v) => `${v}%`} sx={{ maxWidth: 260 }} />
);

const AdminDocSettingsTab = () => {
  const types = useDocTypes();
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(null);         // 'save' | 'sample'
  const [message, setMessage] = useState(null);   // { severity, text }
  const [kind, setKind] = useState('download');
  const take = (v) => {
    const x = { ...v, stampPicture: v.stampPicture || null, companyLogo: v.companyLogo || null, watermarkText: v.watermarkText || '', copyReturnDays: String(v.copyReturnDays) };
    setSaved(x); setForm(x);
  };
  useEffect(() => {
    getDmsSettingsApi().then(({ data }) => take(data.data))
      .catch((err) => setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings could not be loaded.' }));
  }, []);
  if (!form) return message ? <Alert severity={message.severity}>{message.text}</Alert> : <SettingsSkeleton />;

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key, value) => setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value].sort() }));
  const days = Number(form.copyReturnDays), daysOk = days >= 1 && days <= 90;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const upload = (key) => (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) { setMessage({ severity: 'error', text: 'Use a PNG or JPG picture.' }); return; }
    if (file.size > 300 * 1024) { setMessage({ severity: 'error', text: 'A picture can have up to 300 KB.' }); return; }
    const reader = new FileReader();
    reader.onload = () => { setMessage(null); set(key)(reader.result); };
    reader.readAsDataURL(file);
  };
  const run = async (what, call, done, failed) => {
    setBusy(what); setMessage(null);
    try { done((await call()).data); }
    catch (err) { setMessage({ severity: 'error', text: err.response?.data instanceof Blob ? await blobErrorMessage(err, failed) : err.response?.data?.message || failed }); }
    finally { setBusy(null); }
  };
  const save = () => run('save', () => saveDmsSettingsApi({ ...form, copyReturnDays: days }),
    (data) => { take(data.data); setMessage({ severity: 'success', text: 'Saved. Every document that is opened or downloaded from now on looks like this.' }); }, 'The settings were not saved.');
  const sample = () => run('sample', () => getStampSampleApi({ ...form, copyReturnDays: daysOk ? days : 7 }), (data) => {
    const url = URL.createObjectURL(data);
    Object.assign(document.createElement('a'), { href: url, download: 'stamp-sample.pdf' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'The sample could not be made.');

  const picture = (key, name) => (
    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
      <Box sx={{ width: 120, height: 48, border: `1px dashed ${UI.hairline}`, borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#FAFBFC', overflow: 'hidden' }}>
        {form[key] ? <Box component="img" src={form[key]} alt={name} sx={{ maxWidth: '100%', maxHeight: '100%' }} />
          : <Typography variant="caption" color="text.disabled">No {name}</Typography>}
      </Box>
      <Button size="small" component="label" variant="outlined" startIcon={<UploadIcon />}>{form[key] ? 'Replace' : 'Upload'}
        <input hidden type="file" accept="image/png,image/jpeg" aria-label={`Upload ${name}`} onChange={upload(key)} />
      </Button>
      {form[key] && <Button size="small" color="error" startIcon={<ClearIcon />} onClick={() => set(key)(null)}>Clear</Button>}
    </Stack>
  );
  const boxes = (key, options) => (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
      {options.map((o) => (
        <FormControlLabel key={o.value} label={<Typography variant="body2">{o.label.split(' — ')[0]}</Typography>}
                          control={<Checkbox size="small" checked={form[key].includes(o.value)} onChange={() => toggle(key, o.value)} />} />
      ))}
    </Box>
  );
  const templates = <Link to="/admin?tab=pdf-templates&area=DOCUMENTS">PDF templates</Link>;

  return (
    <DesignGrid>
      <Card>
        <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, borderBottom: `1px solid ${UI.hairline}` }}>
          <Typography variant="h6">Downloads, copies and stamps</Typography>
          <Typography variant="body2" color="text.secondary">
            What is added to PDF documents when people read, print or download them. The stored file never changes.
          </Typography>
          {message && <Alert severity={message.severity} onClose={() => setMessage(null)} sx={{ mt: 1.5 }}>{message.text}</Alert>}
        </Box>

        <Section title="Company logo" subtitle="At the top of every page. It is not part of the stamp. PNG or JPG, up to 300 KB.">
          <Row label="Image">{picture('companyLogo', 'logo')}</Row>
          <Row label="Position">
            <Segmented size="sm" value={form.logoPosition} onChange={set('logoPosition')} ariaLabel="Logo position"
                       options={[{ value: 'NONE', label: 'Hidden' }, { value: 'LEFT', label: 'Left' }, { value: 'CENTER', label: 'Centre' }, { value: 'RIGHT', label: 'Right' }]} />
          </Row>
          <Row label="Size">
            <Slider size="small" min={12} max={48} value={form.logoHeight} aria-label="Logo size" onChange={(_, v) => set('logoHeight')(v)} disabled={form.logoPosition === 'NONE'}
                    valueLabelDisplay="auto" valueLabelFormat={(v) => `${v} pt`} sx={{ maxWidth: 260 }} />
          </Row>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
            Pages with a header (approval page, documents written in the app) take their logo, header, footer and page numbers from {templates}. This logo is used there if that design has none.
          </Typography>
        </Section>

        <Section title="Stamp" subtitle="The text says what the copy is, for example UNCONTROLLED COPY, and is always there. You can add your own stamp picture.">
          <Row label="Picture">{picture('stampPicture', 'picture')}</Row>
          <Row label="Position">
            <Segmented size="sm" value={form.stampPosition} onChange={set('stampPosition')} ariaLabel="Stamp position"
                       options={[{ value: 'DIAGONAL', label: 'Across the page' }, { value: 'MIDDLE', label: 'Middle' }, { value: 'TOP', label: 'Top' }]} />
          </Row>
          <Row label="Size">
            <Segmented size="sm" value={form.stampSize} onChange={set('stampSize')} ariaLabel="Stamp size"
                       options={[{ value: 'SMALL', label: 'Small' }, { value: 'MEDIUM', label: 'Medium' }, { value: 'LARGE', label: 'Large' }]} />
          </Row>
          <Row label="Strength"><Percent label="Stamp strength" min={10} value={form.stampStrength} onChange={set('stampStrength')} /></Row>
        </Section>

        <Section title="Watermark" subtitle="A second faint mark on every page. It moves below the stamp when the stamp is in the middle.">
          <Row label="Type">
            <Segmented size="sm" value={form.watermarkType} onChange={set('watermarkType')} ariaLabel="Watermark type"
                       options={[{ value: 'NONE', label: 'None' }, { value: 'USER_STAMP', label: 'Name & time' }, { value: 'TEXT', label: 'Text' }, { value: 'LOGO', label: 'Logo' }]} />
          </Row>
          {form.watermarkType === 'TEXT' && (
            <Row label="Text">
              <TextField size="small" fullWidth value={form.watermarkText} onChange={(e) => set('watermarkText')(e.target.value)} placeholder="e.g. CONFIDENTIAL" inputProps={{ maxLength: 120, 'aria-label': 'Watermark text' }} />
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                {TAGS.map(([tag, label]) => <Chip key={tag} size="small" variant="outlined" label={label} onClick={() => set('watermarkText')(`${form.watermarkText}${form.watermarkText ? ' ' : ''}${tag}`.slice(0, 120))} />)}
              </Stack>
            </Row>
          )}
          {form.watermarkType === 'LOGO' && !form.companyLogo && <Alert severity="info" sx={{ my: 1 }}>Upload the company logo above to use it as watermark.</Alert>}
          {form.watermarkType !== 'NONE' && (<>
            <Row label="Strength"><Percent label="Watermark strength" min={5} value={form.watermarkStrength} onChange={set('watermarkStrength')} /></Row>
            <Row label="Angle">
              <Segmented size="sm" value={form.watermarkAngle} onChange={set('watermarkAngle')} ariaLabel="Watermark angle"
                         options={[{ value: 45, label: 'Diagonal' }, { value: 0, label: 'Flat' }]} />
            </Row>
          </>)}
        </Section>

        <Section title="Read on screen only"
                 subtitle="Effective documents with a tick can't be downloaded as an uncontrolled copy. People read them on screen or ask for a controlled copy. “Download Original Files” still works for those who have it.">
          <Typography variant="subtitle2">Types</Typography>
          {boxes('noDownloadCategories', types.map((t) => ({ value: t.code, label: t.name })))}
          <Typography variant="subtitle2" sx={{ mt: 1.5 }}>Access levels</Typography>
          {boxes('noDownloadLevels', ACCESS_LEVELS)}
        </Section>

        <Section title="Recalled copies" subtitle="After these days the keeper and the issuer get reminders.">
          <TextField type="number" size="small" label="Days to return a copy" value={form.copyReturnDays} inputProps={{ min: 1, max: 90 }} error={!daysOk}
                     helperText={daysOk ? undefined : 'From 1 to 90 days.'} onChange={(e) => set('copyReturnDays')(e.target.value)} />
        </Section>

        <Divider />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2.5, py: 1.75 }}>
          <Button variant="contained" onClick={save} disabled={!!busy || !daysOk || !dirty}>{busy === 'save' ? 'Saving…' : 'Save changes'}</Button>
          <Button variant="outlined" startIcon={busy === 'sample' ? <CircularProgress size={14} /> : <PdfIcon />} onClick={sample} disabled={!!busy}>Download sample PDF</Button>
          {dirty && <Button onClick={() => setForm(saved)} disabled={!!busy}>Discard changes</Button>}
        </Stack>
      </Card>

      <PreviewColumn unsaved={dirty} note={NOTES[kind]}>
        <Box sx={{ mb: 1 }}>
          <Segmented size="sm" value={kind} onChange={setKind} ariaLabel="Show the preview of"
                     options={[{ value: 'download', label: 'Download' }, { value: 'copy', label: 'Copy' }, { value: 'draft', label: 'Draft' }]} />
        </Box>
        <StampPreview f={form} kind={kind} user={user?.username || 'username'} />
      </PreviewColumn>
    </DesignGrid>
  );
};

export default AdminDocSettingsTab;
