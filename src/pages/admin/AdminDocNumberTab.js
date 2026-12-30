import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { Edit as EditIcon } from '@mui/icons-material';
import { getNumberRulesApi, saveNumberRuleApi } from '../../api/dmsApi';
import { categoryLabel, useDocTypes } from '../dms/docTypes';
import { SkeletonTableRows } from '../../components/ui';

const DATES = [
  { value: 'yyyyMM', label: 'Year and month (202612)' },
  { value: 'yyMM',   label: 'Year and month, short (2612)' },
  { value: 'yyyy',   label: 'Year (2026)' },
  { value: 'yy',     label: 'Year, short (26)' },
  { value: '',       label: 'No date' },
];
const mono = { fontFamily: 'monospace', fontWeight: 600 };

/** What the running number looks like with these settings. */
const shape = (r) => {
  const now = new Date();
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const date = { yyyyMM: y + m, yyMM: y.slice(2) + m, yyyy: y, yy: y.slice(2) }[r.datePattern];
  return [r.prefix.trim(), r.withSite && 'SITE', r.withDepartment && 'DEPT', date, '1'.padStart(r.sequenceWidth, '0')].filter(Boolean).join(r.separator);
};

const AdminDocNumberTab = () => {
  useDocTypes();   // names of the types
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const load = useCallback(() => getNumberRulesApi()
    .then(({ data }) => { setRows(data?.data || []); setError(null); })
    .catch((err) => { setRows([]); setError(err.response?.data?.message || 'The numbering rules could not be loaded.'); }), []);
  useEffect(() => { load(); }, [load]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const save = async () => {
    setSaving(true); setSaveError(null);
    try {
      const { category, prefix, datePattern, sequenceWidth, separator, withDepartment, withSite } = form;
      await saveNumberRuleApi({ category, prefix: prefix.trim(), datePattern, sequenceWidth, separator, withDepartment, withSite });
      setForm(null);
      load();
    } catch (err) {
      setSaveError(err.response?.data?.message || 'The change was not saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {['Type', 'Prefix', 'Date', 'Digits', 'Next number', ''].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}
            </TableRow>
          </TableHead>
          <TableBody>
            {!rows ? <SkeletonTableRows rows={8} cols={6} /> : rows.map((r) => (
              <TableRow key={r.category} hover>
                <TableCell>{categoryLabel(r.category)} {!r.custom && <Chip size="small" label="Standard" sx={{ ml: 0.5 }} />}</TableCell>
                <TableCell sx={mono}>{r.prefix}</TableCell>
                <TableCell>{DATES.find((d) => d.value === r.datePattern)?.label || r.datePattern}</TableCell>
                <TableCell>{r.sequenceWidth}</TableCell>
                <TableCell sx={mono}>{r.nextNumber || '—'}</TableCell>
                <TableCell align="right">
                  <Tooltip title="Change">
                    <IconButton size="small" onClick={() => { setSaveError(null); setForm({ ...r }); }}
                                aria-label={`Change numbering of ${categoryLabel(r.category)}`}><EditIcon fontSize="small" /></IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Dialog open={!!form} onClose={() => !saving && setForm(null)} maxWidth="xs" fullWidth>
        {form && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Numbering: {categoryLabel(form.category)}</DialogTitle>
            <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
              {saveError && <Alert severity="error">{saveError}</Alert>}
              <TextField label="Prefix" size="small" required value={form.prefix} onChange={set('prefix')} inputProps={{ maxLength: 20 }}
                         helperText="Letters, digits, dots, dashes and underscores" />
              <Box>
                {[['withSite', 'Add the site code'], ['withDepartment', 'Add the department code']].map(([k, label]) => (
                  <FormControlLabel key={k} label={<Typography variant="body2">{label}</Typography>}
                                    control={<Checkbox size="small" checked={!!form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.checked }))} />} />
                ))}
              </Box>
              <TextField select label="Date" size="small" value={form.datePattern} onChange={set('datePattern')}
                         helperText="The running number starts again with each new date.">
                {DATES.map((d) => <MenuItem key={d.value} value={d.value}>{d.label}</MenuItem>)}
              </TextField>
              <TextField select label="Digits in the running number" size="small" value={form.sequenceWidth}
                         onChange={(e) => setForm((f) => ({ ...f, sequenceWidth: Number(e.target.value) }))}>
                {[2, 3, 4, 5, 6, 7, 8].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
              </TextField>
              <TextField select label="Separator" size="small" value={form.separator} onChange={set('separator')}>
                {[['-', 'Dash ( - )'], ['_', 'Underscore ( _ )'], ['.', 'Dot ( . )']].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
              </TextField>
              <Typography variant="body2">First number: <span style={mono}>{shape(form)}</span></Typography>
              <Typography variant="caption" color="text.secondary">Only new documents use this. Existing numbers stay as they are.</Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
              <Button variant="contained" onClick={save} disabled={saving || !form.prefix.trim()}>{saving ? 'Saving…' : 'Save'}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
};

export default AdminDocNumberTab;
