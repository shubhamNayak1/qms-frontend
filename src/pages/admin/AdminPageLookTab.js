import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Card, Chip, CircularProgress, Divider, Slider, Stack, TextField, Typography } from '@mui/material';
import { Close as ClearIcon, PictureAsPdfOutlined as PdfIcon, UploadFileOutlined as UploadIcon } from '@mui/icons-material';
import { getPageLookApi, getPageSampleApi, savePageLookApi } from '../../api/dmsApi';
import { Segmented, SettingsSkeleton, UI } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';
import { blobErrorMessage } from '../../utils/helpers';
import { DesignGrid, FrameFields, PreviewColumn, Row, Section, TAGS, useTextFields } from './DesignParts';
import StampPreview from './StampPreview';

const FRAME_TAGS = [...TAGS.filter((t) => t.token !== '{module}').map((t) => (t.token === '{record}' ? { ...t, label: 'Document no.' } : t)),
  { token: '{version}', label: 'Version' }, { token: '{effective}', label: 'Effective date' }];
const WATERMARK_TAGS = [['{record}', 'Document no.'], ['{version}', 'Version'], ['{title}', 'Title'], ['{user}', 'User'], ['{date}', 'Date']];
const NOTES = {
  download: 'An effective document that someone reads, prints or downloads.',
  copy: 'A numbered copy that was issued to someone.',
  draft: 'A draft, or a document in review. The stamp picture is left out, so that a draft never looks approved.',
};
const PAGES = {
  with: 'With header: the approval page, documents written in the app, and uploaded PDFs when their type says so.',
  without: 'Without header: the pages of all other uploaded PDFs.',
};

const Percent = ({ label, value, onChange, min }) => (
  <Slider size="small" min={min} max={60} value={value} aria-label={label} onChange={(_, v) => onChange(v)}
          valueLabelDisplay="auto" valueLabelFormat={(v) => `${v}%`} sx={{ maxWidth: 260 }} />
);

/** Everything that people see on the PDF pages of documents, saved together. */
const AdminPageLookTab = () => {
  const { user } = useAuth();
  const [screen, setScreen] = useState(null);     // what the server sent
  const [form, setForm] = useState(null);         // logo, stamp and watermark
  const [frame, setFrame] = useState({});         // own header and footer
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(null);         // 'save' | 'sample'
  const [message, setMessage] = useState(null);   // { severity, text }
  const [kind, setKind] = useState('download');
  const [page, setPage] = useState('with');
  const { txt, insertTag } = useTextFields(frame, setFrame);

  const show = useCallback((look, f) => { setForm(look); setFrame(f); setSaved(JSON.stringify([look, f])); }, []);
  const take = useCallback((v) => { setScreen(v); show({ ...v.look, watermarkText: v.look.watermarkText || '' }, v.frame); }, [show]);
  useEffect(() => {
    getPageLookApi().then(({ data }) => take(data.data))
      .catch((err) => setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings could not be loaded.' }));
  }, [take]);
  if (!form) return message ? <Alert severity={message.severity}>{message.text}</Alert> : <SettingsSkeleton sections={2} rows={4} />;

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const setInFrame = (key) => (value) => setFrame((f) => ({ ...f, [key]: value }));
  const dirty = JSON.stringify([form, frame]) !== saved;
  const shown = frame.own ? frame : screen.shared;
  const headerLogo = form.companyLogo || screen.sharedLogo;

  const upload = (key, limit) => (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) { setMessage({ severity: 'error', text: 'Use a PNG or JPG picture.' }); return; }
    if (file.size > limit * 1024) { setMessage({ severity: 'error', text: `This picture can have up to ${limit} KB.` }); return; }
    const reader = new FileReader();
    reader.onload = () => { setMessage(null); set(key)(reader.result); };
    reader.readAsDataURL(file);
  };
  const body = () => ({ look: form, frame: screen.mayChangeFrame ? frame : null });
  const run = async (what, call, done, failed) => {
    setBusy(what); setMessage(null);
    try { done((await call()).data); }
    catch (err) { setMessage({ severity: 'error', text: err.response?.data instanceof Blob ? await blobErrorMessage(err, failed) : err.response?.data?.message || failed }); }
    finally { setBusy(null); }
  };
  const save = () => run('save', () => savePageLookApi(body()),
    (data) => { take(data.data); setMessage({ severity: 'success', text: 'Saved. Every document that is opened or downloaded from now on looks like this.' }); }, 'The settings were not saved.');
  const sample = () => run('sample', () => getPageSampleApi(body()), (data) => {
    const url = URL.createObjectURL(data);
    Object.assign(document.createElement('a'), { href: url, download: 'page-sample.pdf' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'The sample could not be made.');

  const picture = (key, name, limit) => (
    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
      <Box sx={{ width: 120, height: 48, border: `1px dashed ${UI.hairline}`, borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#FAFBFC', overflow: 'hidden' }}>
        {form[key] ? <Box component="img" src={form[key]} alt={name} sx={{ maxWidth: '100%', maxHeight: '100%' }} />
          : <Typography variant="caption" color="text.disabled">No {name}</Typography>}
      </Box>
      <Button size="small" component="label" variant="outlined" startIcon={<UploadIcon />}>{form[key] ? 'Replace' : 'Upload'}
        <input hidden type="file" accept="image/png,image/jpeg" aria-label={`Upload ${name}`} onChange={upload(key, limit)} />
      </Button>
      {form[key] && <Button size="small" color="error" startIcon={<ClearIcon />} onClick={() => set(key)(null)}>Clear</Button>}
    </Stack>
  );

  return (
    <DesignGrid>
      <Card>
        <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, borderBottom: `1px solid ${UI.hairline}` }}>
          <Typography variant="h6">PDF design and stamps</Typography>
          <Typography variant="body2" color="text.secondary">
            Everything people see on the PDF pages of documents when they read, print or download them. The stored file never changes.
          </Typography>
          {message && <Alert severity={message.severity} onClose={() => setMessage(null)} sx={{ mt: 1.5 }}>{message.text}</Alert>}
        </Box>

        <Section title="Company logo" subtitle="At the top of every page: in the header, or in the same place on pages without a header. PNG or JPG, up to 500 KB.">
          <Row label="Image">{picture('companyLogo', 'logo', 500)}</Row>
          <Row label="Position">
            <Segmented size="sm" value={form.logoPosition} onChange={set('logoPosition')} ariaLabel="Logo position"
                       options={[{ value: 'NONE', label: 'Hidden' }, { value: 'LEFT', label: 'Left' }, { value: 'CENTER', label: 'Centre' }, { value: 'RIGHT', label: 'Right' }]} />
          </Row>
          <Row label="Size">
            <Slider size="small" min={12} max={48} value={form.logoHeight} aria-label="Logo size" onChange={(_, v) => set('logoHeight')(v)} disabled={form.logoPosition === 'NONE'}
                    valueLabelDisplay="auto" valueLabelFormat={(v) => `${v} pt`} sx={{ maxWidth: 260 }} />
          </Row>
          {!form.companyLogo && screen.sharedLogo && (
            <Typography variant="caption" color="text.secondary" component="div">Until you upload one, headers show the logo from PDF templates.</Typography>
          )}
        </Section>

        <Section title="Header and footer" subtitle="On the approval page and on every page of documents written in the app. Uploaded PDFs get it on every page when their type says so.">
          <Row label="Use">
            <Segmented size="sm" value={frame.own ? 'own' : 'shared'} onChange={(v) => screen.mayChangeFrame && setInFrame('own')(v === 'own')} ariaLabel="Header and footer"
                       options={[{ value: 'shared', label: 'Same as PDF templates' }, { value: 'own', label: 'Own for DMS' }]} />
          </Row>
          <Typography variant="caption" color="text.secondary" component="div">
            {!screen.mayChangeFrame ? 'Only QA Head, QA Manager or Super Admin can change the header and footer.'
              : frame.own ? <>Set them below. Uploaded PDFs: see <Link to="/admin?tab=dms&section=types">Types</Link>.</>
                : <>Taken from “All documents” in <Link to="/admin?tab=pdf-templates">PDF templates</Link>, without “Printed by”: the lines of the stamp already say who printed the page and when.</>}
          </Typography>
        </Section>
        {frame.own && (
          <FrameFields form={frame} set={setInFrame} txt={txt} insertTag={insertTag} tags={FRAME_TAGS} disabled={!screen.mayChangeFrame}
                       logoInCentre={form.logoPosition === 'CENTER' && !!headerLogo} />
        )}

        <Section title="Stamp" subtitle="The text says what the copy is, for example UNCONTROLLED COPY, and is always there. You can add your own stamp picture.">
          <Row label="Picture">{picture('stampPicture', 'picture', 300)}</Row>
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
                {WATERMARK_TAGS.map(([tag, label]) => <Chip key={tag} size="small" variant="outlined" label={label} onClick={() => set('watermarkText')(`${form.watermarkText}${form.watermarkText ? ' ' : ''}${tag}`.slice(0, 120))} />)}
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

        <Divider />
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 2.5, py: 1.75 }}>
          <Button variant="contained" onClick={save} disabled={!!busy || !dirty}>{busy === 'save' ? 'Saving…' : 'Save changes'}</Button>
          <Button variant="outlined" startIcon={busy === 'sample' ? <CircularProgress size={14} /> : <PdfIcon />} onClick={sample} disabled={!!busy}>Download sample PDF</Button>
          {dirty && <Button onClick={() => show(...JSON.parse(saved))} disabled={!!busy}>Discard changes</Button>}
        </Stack>
      </Card>

      <PreviewColumn unsaved={dirty} note={<>{NOTES[kind]} {PAGES[page]}</>}>
        <Stack spacing={0.75} alignItems="flex-start" sx={{ mb: 1 }}>
          <Segmented size="sm" value={kind} onChange={setKind} ariaLabel="Show the preview of"
                     options={[{ value: 'download', label: 'Download' }, { value: 'copy', label: 'Copy' }, { value: 'draft', label: 'Draft' }]} />
          <Segmented size="sm" value={page} onChange={setPage} ariaLabel="Kind of page"
                     options={[{ value: 'with', label: 'With header' }, { value: 'without', label: 'Without' }]} />
        </Stack>
        <StampPreview f={form} frame={page === 'with' ? shown : null} sharedLogo={screen.sharedLogo} kind={kind} user={user?.username || 'username'}
                      name={user?.name || user?.fullName || user?.username || 'Current user'} />
      </PreviewColumn>
    </DesignGrid>
  );
};

export default AdminPageLookTab;
