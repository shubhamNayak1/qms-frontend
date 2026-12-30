import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Checkbox, Divider, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import { getDmsSettingsApi, saveDmsSettingsApi } from '../../api/dmsApi';
import { SettingsSkeleton, UI } from '../../components/ui';
import { ACCESS_LEVELS } from '../dms/UploadDocumentDialog';
import { useDocTypes } from '../dms/docTypes';
import { Section } from './DesignParts';

/** Which documents can only be read on screen, and how long a recalled copy may stay out. */
const AdminDocSettingsTab = () => {
  const types = useDocTypes();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);   // { severity, text }
  const take = (v) => { const x = { ...v, copyReturnDays: String(v.copyReturnDays) }; setSaved(x); setForm(x); };
  useEffect(() => {
    getDmsSettingsApi().then(({ data }) => take(data.data))
      .catch((err) => setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings could not be loaded.' }));
  }, []);
  if (!form) return message ? <Alert severity={message.severity}>{message.text}</Alert> : <SettingsSkeleton />;

  const toggle = (key, value) => setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value].sort() }));
  const days = Number(form.copyReturnDays), daysOk = days >= 1 && days <= 90;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true); setMessage(null);
    try { take((await saveDmsSettingsApi({ ...form, copyReturnDays: days })).data.data); setMessage({ severity: 'success', text: 'Saved.' }); }
    catch (err) { setMessage({ severity: 'error', text: err.response?.data?.message || 'The settings were not saved.' }); }
    finally { setBusy(false); }
  };
  const boxes = (key, options) => (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
      {options.map((o) => (
        <FormControlLabel key={o.value} label={<Typography variant="body2">{o.label.split(' — ')[0]}</Typography>}
                          control={<Checkbox size="small" checked={form[key].includes(o.value)} onChange={() => toggle(key, o.value)} />} />
      ))}
    </Box>
  );

  return (
    <Card sx={{ maxWidth: 900 }}>
      <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5, borderBottom: `1px solid ${UI.hairline}` }}>
        <Typography variant="h6">Downloads and copies</Typography>
        <Typography variant="body2" color="text.secondary">Rules for effective documents and for numbered copies.</Typography>
        {message && <Alert severity={message.severity} onClose={() => setMessage(null)} sx={{ mt: 1.5 }}>{message.text}</Alert>}
      </Box>
      <Section title="Read on screen only"
               subtitle="Effective documents with a tick can't be downloaded as an uncontrolled copy. People read them on screen or ask for a controlled copy. “Download Original Files” still works for those who have it.">
        <Typography variant="subtitle2">Types</Typography>
        {boxes('noDownloadCategories', types.map((t) => ({ value: t.code, label: t.name })))}
        <Typography variant="subtitle2" sx={{ mt: 1.5 }}>Access levels</Typography>
        {boxes('noDownloadLevels', ACCESS_LEVELS)}
      </Section>
      <Section title="Recalled copies" subtitle="After these days the keeper and the issuer get reminders.">
        <TextField type="number" size="small" sx={{ width: 220 }} label="Days to return a copy" value={form.copyReturnDays} inputProps={{ min: 1, max: 90 }} error={!daysOk}
                   helperText={daysOk ? undefined : 'From 1 to 90 days.'} onChange={(e) => setForm((f) => ({ ...f, copyReturnDays: e.target.value }))} />
      </Section>
      <Divider />
      <Stack direction="row" spacing={1} sx={{ px: 2.5, py: 1.75 }}>
        <Button variant="contained" onClick={save} disabled={busy || !daysOk || !dirty}>{busy ? 'Saving…' : 'Save changes'}</Button>
        {dirty && <Button onClick={() => setForm(saved)} disabled={busy}>Discard changes</Button>}
      </Stack>
    </Card>
  );
};

export default AdminDocSettingsTab;
