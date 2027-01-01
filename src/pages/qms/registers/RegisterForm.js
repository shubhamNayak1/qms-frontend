import React, { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem, Switch, TextField, Typography,
} from '@mui/material';
import { getCapaOwnersApi, getRegisterPeopleApi } from '../../../api/registersApi';
import { useAuth } from '../../../store/AuthContext';
import { getCapasApi } from '../../../api/qmsApi';

const call = (v, ...args) => (typeof v === 'function' ? v(...args) : v);
const blank = (v) => v == null || String(v).trim() === '';

/** Names of active users to choose from; another name (an outside analyst) may be typed. */
const PersonField = ({ value, onChange, ...rest }) => {
  const [names, setNames] = useState([]);
  useEffect(() => {
    let on = true;
    getRegisterPeopleApi().then(({ data }) => on && setNames(data?.data || []))
      .catch(() => {});
    return () => { on = false; };
  }, []);
  return (
    <Autocomplete freeSolo size="small" options={names} value={value || ''} inputValue={value || ''} onInputChange={(_, v) => onChange(v)}
                  renderInput={(params) => <TextField {...params} {...rest} />} />
  );
};

/** People who may fill in and submit a CAPA; the signed-in person is proposed when they are one of them. */
const CapaOwnerField = ({ value, onChange, ...rest }) => {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  useEffect(() => {
    let on = true;
    getCapaOwnersApi().then(({ data }) => {
      if (!on) return;
      setList(data?.data || []);
      if ((data?.data || []).some((p) => p.id === user?.id)) onChange(user.id);
    }).catch(() => {});
    return () => { on = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Autocomplete size="small" options={list} getOptionLabel={(p) => p.name} isOptionEqualToValue={(a, b) => a.id === b.id}
                  renderOption={(props, p) => <li {...props} key={p.id}>{p.name}</li>}
                  value={list.find((p) => p.id === value) || null} onChange={(_, p) => onChange(p?.id ?? null)}
                  renderInput={(params) => <TextField {...params} {...rest} />} />
  );
};

const CapaField = ({ value, onChange, ...rest }) => {
  const [list, setList] = useState([]);
  useEffect(() => {
    let on = true;
    getCapasApi({ page: 0, size: 200 }).then(({ data }) => on && setList(data?.data?.content || [])).catch(() => {});
    return () => { on = false; };
  }, []);
  return (
    <Autocomplete size="small" options={list} value={list.find((c) => c.id === value) || null} onChange={(_, c) => onChange(c?.id ?? null)}
                  getOptionLabel={(c) => `${c.recordNumber} · ${c.title}`} isOptionEqualToValue={(a, b) => a.id === b.id}
                  renderInput={(params) => <TextField {...params} {...rest} />} />
  );
};

/** RPN and level of three scores, as the server works them out. */
export const rpnOf = (values, names) => {
  if (names.some((n) => !values[n])) return null;
  const rpn = names.reduce((x, n) => x * Number(values[n]), 1);
  return { rpn, level: rpn >= 100 ? 'CRITICAL' : rpn >= 50 ? 'HIGH' : rpn >= 25 ? 'MEDIUM' : 'LOW' };
};

/**
 * A dialog made from field descriptions (see registerConfig). `row` is the
 * entry it works on, `initial` the values to start with. `onSave(values)`
 * returns a promise; its error message is shown in the dialog.
 */
const RegisterForm = ({ title, subtitle, fields = [], row = {}, initial = {}, editing = false, score, confirm, saveLabel = 'Save', onSave, onClose }) => {
  const [values, setValues] = useState(() => {
    const v = {};
    fields.forEach((f) => {
      const given = initial[f.name];
      v[f.name] = given !== undefined && given !== null ? (f.type === 'datetime' ? String(given).slice(0, 16) : given)
        : !editing && f.initial !== undefined ? f.initial : f.type === 'switch' ? false : '';
    });
    return v;
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const shown = fields.filter((f) => !f.show || f.show(values, row));
  const required = (f) => (typeof f.required === 'function' ? f.required(row, values) : !!f.required);
  const missing = shown.filter((f) => required(f) && blank(values[f.name]));
  const set = (name) => (v) => setValues((prev) => ({ ...prev, [name]: v }));
  const total = score && rpnOf(values, score);

  const save = async () => {
    setTried(true);
    if (missing.length) { setError(`Fill in: ${missing.map((f) => f.label).join(', ')}.`); return; }
    setBusy(true); setError(null);
    const out = {};
    shown.forEach((f) => { const v = values[f.name]; out[f.name] = typeof v === 'string' ? (v.trim() || null) : v; });
    try { await onSave(out); } catch (e) { setError(e.response?.data?.message || e.message); setBusy(false); }
  };

  const input = (f) => {
    const common = {
      label: f.label, required: required(f), size: 'small', fullWidth: true, helperText: f.help, disabled: editing && f.lockOnEdit,
      error: tried && required(f) && blank(values[f.name]),
    };
    const onText = (e) => set(f.name)(e.target.value);
    if (f.type === 'switch') return <FormControlLabel control={<Switch checked={!!values[f.name]} onChange={(e) => set(f.name)(e.target.checked)} />} label={f.label} />;
    if (f.type === 'person') return <PersonField {...common} value={values[f.name]} onChange={set(f.name)} />;
    if (f.type === 'capaOwner') return <CapaOwnerField {...common} value={values[f.name] || null} onChange={set(f.name)} />;
    if (f.type === 'capa') return <CapaField {...common} value={values[f.name] || null} onChange={set(f.name)} />;
    if (f.options) {
      const options = call(f.options, row);
      return (
        <TextField {...common} select value={values[f.name]} onChange={onText}
                   {...(f.showEmpty && options.some((o) => o.value === '') ? { SelectProps: { displayEmpty: true }, InputLabelProps: { shrink: true } } : {})}>
          {!required(f) && !options.some((o) => o.value === '') && <MenuItem value=""><em>None</em></MenuItem>}
          {options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </TextField>
      );
    }
    if (f.type === 'long') return <TextField {...common} multiline minRows={3} value={values[f.name]} onChange={onText} />;
    const type = { date: 'date', datetime: 'datetime-local', number: 'number' }[f.type] || 'text';
    return <TextField {...common} type={type} value={values[f.name]} onChange={onText} inputProps={type === 'number' ? { step: 'any' } : { maxLength: 200 }}
                      InputLabelProps={type.startsWith('date') ? { shrink: true } : undefined} />;
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{title}{subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}</DialogTitle>
      <DialogContent dividers>
        {confirm && <Typography variant="body2" sx={{ mb: fields.length ? 2 : 0 }}>{confirm}</Typography>}
        <Grid container spacing={2}>{shown.map((f) => <Grid item key={f.name} xs={12} sm={f.xs || 6}>{input(f)}</Grid>)}</Grid>
        {total && <Typography variant="body2" sx={{ mt: 2 }}>RPN <strong>{total.rpn}</strong> of 125: {total.level.toLowerCase()}</Typography>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{saveLabel}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default RegisterForm;
