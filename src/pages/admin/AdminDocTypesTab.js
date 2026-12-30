import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper,
  Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { Add as AddIcon, Edit as EditIcon } from '@mui/icons-material';
import { addDocTypeApi, getDocTypesApi, saveDocTypeApi } from '../../api/dmsApi';
import { DETAIL_FIELDS, loadDocTypes } from '../dms/docTypes';
import { SkeletonTableRows } from '../../components/ui';

const NEW = { code: '', name: '', active: true, requiredFields: [], reviewStep: true, reviewDays: 5, approvalDays: 5, approversNeeded: 1, inOrder: false, reviewMonths: 24, external: false, changeRequest: false, retentionYears: '', versionScheme: 'DECIMAL', approvalPage: true, pageDesign: false, outline: '' };
const SCHEMES = [['DECIMAL', '1.0, 1.1, 2.0'], ['WHOLE', '1, 2, 3'], ['LETTER', 'A, B, C']];
const days = (v) => Number(v) >= 1 && Number(v) <= 90;

const AdminDocTypesTab = () => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const load = useCallback(() => getDocTypesApi().then(({ data }) => { setRows(data?.data || []); setError(null); })
    .catch((err) => { setRows([]); setError(err.response?.data?.message || 'The document types could not be loaded.'); }), []);
  useEffect(() => { load(); }, [load]);

  const open = (row) => { setSaveError(null); setAdding(!row); setForm(row ? { ...row, reviewMonths: row.reviewMonths ?? '', retentionYears: row.retentionYears ?? '', outline: row.outline ?? '' } : NEW); };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const save = async () => {
    setSaving(true); setSaveError(null);
    try {
      const body = { ...form, name: form.name.trim(), reviewDays: Number(form.reviewDays), approvalDays: Number(form.approvalDays), approversNeeded: Number(form.approversNeeded),
        reviewMonths: form.reviewMonths === '' ? null : Number(form.reviewMonths),
        retentionYears: form.retentionYears === '' ? null : Number(form.retentionYears) };
      await (adding ? addDocTypeApi(body) : saveDocTypeApi(form.code, body));
      setForm(null); load(); loadDocTypes();
    } catch (err) {
      setSaveError(err.response?.data?.message || 'The type was not saved.');
    } finally { setSaving(false); }
  };
  const ok = form && form.name.trim() && (!adding || form.code.trim()) && days(form.approvalDays) && days(form.reviewDays)
    && Number(form.approversNeeded) >= 1 && Number(form.approversNeeded) <= 10
    && (form.reviewMonths === '' || (Number(form.reviewMonths) >= 1 && Number(form.reviewMonths) <= 120))
    && (form.retentionYears === '' || (Number(form.retentionYears) >= 1 && Number(form.retentionYears) <= 100));

  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.5 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => open(null)}>Add type</Button>
      </Box>
      <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>{['Type', 'Steps before it is effective', 'Mandatory details', 'Periodic review', 'Kept after closing', ''].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {!rows ? <SkeletonTableRows rows={8} cols={6} /> : rows.map((r) => (
              <TableRow key={r.code} hover sx={{ opacity: r.active ? 1 : 0.55 }}>
                <TableCell>
                  <Typography variant="body2" fontWeight={600}>{r.name}{!r.active && <Chip size="small" label="Disabled" sx={{ ml: 1 }} />}</Typography>
                  <Typography variant="caption" color="text.secondary" fontFamily="monospace">{r.code}</Typography>
                </TableCell>
                <TableCell>{r.changeRequest ? 'Change request, ' : ''}{r.reviewStep ? `Review (${r.reviewDays} days), then approval (${r.approvalDays} days)` : `Approval (${r.approvalDays} days)`}{r.approversNeeded > 1 ? `, ${r.approversNeeded} approvers` : ''}{r.inOrder ? ', one after another' : ''}</TableCell>
                <TableCell>{DETAIL_FIELDS.filter(([k]) => r.requiredFields.includes(k)).map(([, l]) => l).join(', ') || '—'}</TableCell>
                <TableCell>{r.reviewMonths ? `Every ${r.reviewMonths} months` : '—'}</TableCell>
                <TableCell>{r.retentionYears ? `${r.retentionYears} year${r.retentionYears === 1 ? '' : 's'}` : '—'}</TableCell>
                <TableCell align="right">
                  <Tooltip title="Change"><IconButton size="small" onClick={() => open(r)} aria-label={`Change ${r.name}`}><EditIcon fontSize="small" /></IconButton></Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Dialog open={!!form} onClose={() => !saving && setForm(null)} maxWidth="sm" fullWidth>
        {form && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{adding ? 'Add document type' : form.name}</DialogTitle>
            <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
              {saveError && <Alert severity="error">{saveError}</Alert>}
              <TextField label="Name" size="small" required value={form.name} onChange={set('name')} inputProps={{ maxLength: 100 }} />
              {adding && (
                <TextField label="Code" size="small" required value={form.code} inputProps={{ maxLength: 30 }}
                           onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') }))}
                           helperText="Letters, digits and underscores. It can't be changed later." />
              )}
              <Box>
                <Typography variant="subtitle2">Steps before a document is effective</Typography>
                <FormControlLabel control={<Checkbox size="small" checked={form.reviewStep} onChange={(e) => setForm((f) => ({ ...f, reviewStep: e.target.checked }))} />}
                                  label={<Typography variant="body2">Department review before the approval, by someone else</Typography>} />
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mt: 1 }}>
                  <TextField label="Days for the review" type="number" size="small" disabled={!form.reviewStep} value={form.reviewDays} onChange={set('reviewDays')} inputProps={{ min: 1, max: 90 }} />
                  <TextField label="Days for the approval" type="number" size="small" value={form.approvalDays} onChange={set('approvalDays')} inputProps={{ min: 1, max: 90 }} />
                  <TextField label="People who must approve" type="number" size="small" value={form.approversNeeded} onChange={set('approversNeeded')} inputProps={{ min: 1, max: 10 }}
                             helperText="At least this many. Documents already in review keep their number." sx={{ gridColumn: '1 / -1' }} />
                </Box>
                <FormControlLabel control={<Checkbox size="small" checked={!!form.inOrder} onChange={(e) => setForm((f) => ({ ...f, inOrder: e.target.checked }))} />}
                                  label={<Typography variant="body2">One after another, in the order chosen when the document is submitted</Typography>} />
              </Box>
              <TextField label="Periodic review every … months" type="number" size="small" value={form.reviewMonths} onChange={set('reviewMonths')} inputProps={{ min: 1, max: 120 }}
                         helperText="Sets the review date of documents that have none. Empty: no automatic date." />
              <TextField label="Keep closed documents for … years" type="number" size="small" value={form.retentionYears} onChange={set('retentionYears')} inputProps={{ min: 1, max: 100 }}
                         helperText="Counts from the day a version is obsolete, superseded or withdrawn. After that it can go to the archive. Nothing is destroyed." />
              <TextField select label="Versions are written like" size="small" value={form.versionScheme} onChange={set('versionScheme')}
                         helperText={adding ? undefined : 'Counts for new versions. The versions there are keep their names.'}>
                {SCHEMES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
              </TextField>
              <Box sx={{ display: 'grid' }}>
                <FormControlLabel control={<Checkbox size="small" checked={!!form.changeRequest} onChange={(e) => setForm((f) => ({ ...f, changeRequest: e.target.checked }))} />}
                                  label={<Typography variant="body2">New documents and versions need an accepted change request</Typography>} />
                <FormControlLabel control={<Checkbox size="small" checked={!!form.external} onChange={(e) => setForm((f) => ({ ...f, external: e.target.checked }))} />}
                                  label={<Typography variant="body2">External documents: made by others, with publisher, edition and link</Typography>} />
              </Box>
              <Box sx={{ display: 'grid' }}>
                <Typography variant="subtitle2">PDF design</Typography>
                <FormControlLabel control={<Checkbox size="small" checked={!!form.approvalPage} onChange={(e) => setForm((f) => ({ ...f, approvalPage: e.target.checked }))} />}
                                  label={<Typography variant="body2">Approval page in front: number, version, dates and signatures</Typography>} />
                <FormControlLabel control={<Checkbox size="small" checked={!!form.pageDesign} onChange={(e) => setForm((f) => ({ ...f, pageDesign: e.target.checked }))} />}
                                  label={<Typography variant="body2">Header and footer on every page of uploaded PDF files</Typography>} />
                <Typography variant="caption" color="text.secondary">
                  The pages are made a little smaller for the header and footer. The uploaded file itself never changes. Word and Excel files stay as they are. Set the look in Admin, PDF templates.
                </Typography>
              </Box>
              <TextField label="Headings for documents written in the app" size="small" multiline minRows={3} maxRows={10} value={form.outline} onChange={set('outline')}
                         inputProps={{ maxLength: 4000 }} placeholder={'Purpose\nScope\nProcedure'} helperText="One per line. Every new document of this type starts with them." />
              <Box>
                <Typography variant="subtitle2">Mandatory details</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
                  {DETAIL_FIELDS.map(([k, label]) => (
                    <FormControlLabel key={k} label={<Typography variant="body2">{label}</Typography>}
                                      control={<Checkbox size="small" checked={form.requiredFields.includes(k)}
                                                         onChange={(e) => setForm((f) => ({ ...f, requiredFields: e.target.checked ? [...f.requiredFields, k] : f.requiredFields.filter((x) => x !== k) }))} />} />
                  ))}
                </Box>
              </Box>
              {!adding && (
                <FormControlLabel control={<Switch size="small" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />}
                                  label={<Typography variant="body2">Can be chosen for new documents</Typography>} />
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
              <Button variant="contained" onClick={save} disabled={saving || !ok}>{saving ? 'Saving…' : 'Save'}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
};

export default AdminDocTypesTab;
