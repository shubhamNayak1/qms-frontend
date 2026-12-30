import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Slider, TextField, Typography } from '@mui/material';
import { getDmsSettingsApi, getStampSampleApi, saveDmsSettingsApi } from '../../api/dmsApi';
import { SettingsSkeleton } from '../../components/ui';
import { ACCESS_LEVELS } from '../dms/UploadDocumentDialog';
import { blobErrorMessage } from '../../utils/helpers';
import { useDocTypes } from '../dms/docTypes';

const AdminDocSettingsTab = () => {
  const types = useDocTypes();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);   // { severity, text }
  const take = (v) => { const x = { ...v, stampLogo: v.stampLogo || null, copyReturnDays: String(v.copyReturnDays) }; setSaved(x); setForm(x); };
  useEffect(() => {
    getDmsSettingsApi().then(({ data }) => take(data.data))
      .catch((err) => setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings could not be loaded.' }));
  }, []);
  const toggle = (key, value) => setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value].sort() }));
  const body = () => ({ ...form, copyReturnDays: Number(form.copyReturnDays) });
  const [sample, setSample] = useState(null);   // address of the sample page
  useEffect(() => () => { if (sample) URL.revokeObjectURL(sample); }, [sample]);
  const showSample = async () => {
    setMessage(null);
    try { const { data } = await getStampSampleApi(body()); setSample(URL.createObjectURL(data)); }
    catch (err) { setMessage({ severity: 'error', text: await blobErrorMessage(err, 'The sample could not be made.') }); }
  };
  const pickLogo = (file) => {
    if (!file) return;
    if (file.size > 300 * 1024) { setMessage({ severity: 'error', text: 'The logo can have up to 300 KB.' }); return; }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, stampLogo: reader.result }));
    reader.readAsDataURL(file);
  };
  const save = async () => {
    setBusy(true); setMessage(null);
    try {
      const { data } = await saveDmsSettingsApi(body());
      take(data.data); setMessage({ severity: 'success', text: 'Settings saved.' });
    } catch (err) {
      setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings were not saved.' });
    } finally { setBusy(false); }
  };
  const boxes = (key, options) => (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
      {options.map((o) => (
        <FormControlLabel key={o.value} label={<Typography variant="body2">{o.label.split(' — ')[0]}</Typography>}
                          control={<Checkbox size="small" checked={form[key].includes(o.value)} onChange={() => toggle(key, o.value)} />} />
      ))}
    </Box>
  );
  const days = Number(form?.copyReturnDays);
  return (
    <Box sx={{ maxWidth: 860 }}>
      {message && <Alert severity={message.severity} sx={{ mb: 2 }}>{message.text}</Alert>}
      {!form ? !message && <SettingsSkeleton /> : (
        <Paper variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 2.5 }}>
          <Box>
            <Typography fontWeight={700}>Read on screen only</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Effective documents with a tick can't be downloaded as an uncontrolled copy. People read them on screen or ask for a controlled copy.
              “Download Original Files” still works for those who have it.
            </Typography>
            <Typography variant="subtitle2">Types</Typography>
            {boxes('noDownloadCategories', types.map((t) => ({ value: t.code, label: t.name })))}
            <Typography variant="subtitle2" sx={{ mt: 1.5 }}>Access levels</Typography>
            {boxes('noDownloadLevels', ACCESS_LEVELS)}
          </Box>
          <Box>
            <Typography fontWeight={700} sx={{ mb: 1 }}>Recalled copies</Typography>
            <TextField type="number" size="small" label="Days to return a copy" value={form.copyReturnDays} inputProps={{ min: 1, max: 90 }}
                       onChange={(e) => setForm((f) => ({ ...f, copyReturnDays: e.target.value }))}
                       helperText="After that the keeper and the issuer get reminders." />
          </Box>
          <Box>
            <Typography fontWeight={700}>Stamps on downloads and copies</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>The text, the colour and the lines at the bottom stay as they are, so a copy always says what it is.</Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, maxWidth: 560 }}>
              <TextField select size="small" label="Position" value={form.stampPosition} onChange={(e) => setForm((f) => ({ ...f, stampPosition: e.target.value }))}>
                <MenuItem value="DIAGONAL">Across the page</MenuItem><MenuItem value="TOP">At the top</MenuItem>
              </TextField>
              <TextField select size="small" label="Size" value={form.stampSize} onChange={(e) => setForm((f) => ({ ...f, stampSize: e.target.value }))}>
                <MenuItem value="SMALL">Small</MenuItem><MenuItem value="MEDIUM">Medium</MenuItem><MenuItem value="LARGE">Large</MenuItem>
              </TextField>
              <Box>
                <Typography variant="body2" id="stamp-strength">Strength: {form.stampStrength}%</Typography>
                <Slider size="small" min={10} max={60} step={5} value={form.stampStrength} aria-labelledby="stamp-strength" onChange={(_, v) => setForm((f) => ({ ...f, stampStrength: v }))} />
              </Box>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                {form.stampLogo && <Box component="img" src={form.stampLogo} alt="Logo" sx={{ height: 30, maxWidth: 90, objectFit: 'contain' }} />}
                <Button size="small" component="label" variant="outlined">{form.stampLogo ? 'Change logo' : 'Add logo'}
                  <input hidden type="file" accept="image/png,image/jpeg" onChange={(e) => { pickLogo(e.target.files[0]); e.target.value = ''; }} />
                </Button>
                {form.stampLogo && <Button size="small" onClick={() => setForm((f) => ({ ...f, stampLogo: null }))}>No logo</Button>}
              </Box>
            </Box>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
              Pages with the design of Admin, PDF templates show the logo from there. This one is used on all other pages.
            </Typography>
            <Button size="small" sx={{ mt: 1 }} onClick={showSample}>{sample ? 'Show the sample again' : 'Show a sample page'}</Button>
            {sample && <Box component="iframe" title="Sample page" src={sample} sx={{ display: 'block', mt: 1, width: '100%', height: 460, border: '1px solid', borderColor: 'divider' }} />}
          </Box>
          <Box>
            <Button variant="contained" onClick={save} disabled={busy || !(days >= 1 && days <= 90) || JSON.stringify(form) === JSON.stringify(saved)}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </Box>
        </Paper>
      )}
    </Box>
  );
};

export default AdminDocSettingsTab;
