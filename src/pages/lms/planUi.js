import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Autocomplete, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { getProgramsApi } from '../../api/lmsApi';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const messageOf = (e, fallback) => e.response?.data?.message || fallback;

/** Loads a list and gives { rows, error, reload }. */
export const useList = (call, deps = []) => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const reload = useCallback(() => call()
    .then(({ data }) => { setRows(data?.data || []); setError(null); })
    .catch((e) => { setRows([]); setError(messageOf(e, 'The list could not be loaded.')); }), deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload]);
  return { rows, error, reload };
};

/** Trainings that are approved; only these can be planned. */
export const usePrograms = () => useList(() => getProgramsApi({ size: 500 }).then(({ data }) => {
  const list = data?.data?.content || data?.data || [];
  return { data: { data: list.filter((p) => ['APPROVED', 'PLANNED', 'ACTIVE'].includes(p.status) && !p.disabled) } };
}));

/** Fields marked with * that are still empty, as shown on the screen. */
const emptyNeeded = (root) => [...(root?.querySelectorAll('.MuiFormControl-root') || [])].map((el) => {
  const label = el.querySelector('label')?.textContent.trim() || '';
  const input = el.querySelector('input, textarea');
  const filled = input?.value.trim() || el.querySelector('.MuiAutocomplete-tag');
  return label.endsWith('*') && input && !filled ? { label: label.replace(/\s*\*$/, ''), input } : null;
}).filter(Boolean);

export const FormDialog = ({ title, open, onClose, onSave, saveLabel = 'Save', maxWidth = 'sm', children }) => {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setError(null); }, [open]);
  const fields = useRef(null);
  const save = async () => {
    const missing = emptyNeeded(fields.current);   // before the signature is asked for
    if (missing.length) { setError(`Please fill in: ${missing.map((m) => m.label).join(', ')}.`); missing[0].input.focus(); return; }
    setBusy(true); setError(null);
    try { await onSave(); }
    catch (e) { if (!e.esignCancelled) setError(messageOf(e, e.response ? 'It was not saved.' : e.message || 'It was not saved.')); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
      <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack ref={fields} spacing={2} sx={{ pt: 0.5 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {children}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? 'Saving…' : saveLabel}</Button>
      </DialogActions>
    </Dialog>
  );
};

/** Choose one or more things by id. */
export const Pick = ({ label, options, value, onChange, multiple, getLabel, helperText }) => (
  <Autocomplete
    size="small" multiple={!!multiple} disableCloseOnSelect={!!multiple}
    options={options || []} getOptionLabel={getLabel} isOptionEqualToValue={(a, b) => a.id === b.id}
    value={multiple ? (options || []).filter((o) => value.includes(o.id)) : (options || []).find((o) => o.id === value) || null}
    onChange={(_, v) => onChange(multiple ? v.map((o) => o.id) : v?.id ?? null)}
    renderOption={(props, o, { selected }) => <li {...props} key={o.id}>{multiple && <Checkbox size="small" checked={selected} />}{getLabel(o)}</li>}
    renderInput={(p) => <TextField {...p} label={label} helperText={helperText} />} />
);
export const personLabel = (p) => `${p.name || p.username}${p.department ? ` · ${p.department}` : ''}`;
export const programLabel = (p) => `${p.code} · ${p.title}`;
