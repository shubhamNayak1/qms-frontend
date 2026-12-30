import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Switch,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { addTemplateApi, getTemplateFileApi, getTemplatesApi, saveDocumentDownload, switchTemplateApi } from '../../api/dmsApi';
import { EmptyState, SkeletonTableRows } from '../../components/ui';
import { categoryLabel, useDocTypes } from '../dms/docTypes';
import { blobErrorMessage, formatDate } from '../../utils/helpers';

const MARKS = ['title', 'number', 'version', 'type', 'department', 'author', 'date'];

const AdminDocTemplatesTab = () => {
  const types = useDocTypes();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);   // { name, category, file }
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const load = useCallback(() => getTemplatesApi().then(({ data }) => setRows(data.data || [])).catch((err) => { setRows([]); setError(err.response?.data?.message || 'The templates could not be loaded.'); }), []);
  useEffect(() => { load(); }, [load]);
  const run = async (call) => { setError(null); try { await call(); } catch (err) { setError(await blobErrorMessage(err, 'This did not work.')); } };
  const save = async () => {
    setBusy(true); setSaveError(null);
    try { await addTemplateApi(form.file, form.name.trim(), form.category); setForm(null); load(); }
    catch (err) { setSaveError(err.response?.data?.message || 'The template was not saved.'); } finally { setBusy(false); }
  };
  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 720 }}>
          Word and Excel files that new documents are written in. In a Word file these marks are filled in for the author: {MARKS.map((m) => `{{${m}}}`).join(', ')}.
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} sx={{ flexShrink: 0 }} onClick={() => { setSaveError(null); setForm({ name: '', category: '', file: null }); }}>Add template</Button>
      </Box>
      <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead><TableRow>{['Template', 'For', 'File', 'Added', 'In use'].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {!rows ? <SkeletonTableRows rows={3} cols={5} /> : rows.map((t) => (
              <TableRow key={t.id} sx={{ opacity: t.active ? 1 : 0.55 }}>
                <TableCell sx={{ fontWeight: 600 }}>{t.name}</TableCell>
                <TableCell>{t.category ? categoryLabel(t.category) : 'All types'}</TableCell>
                <TableCell><Button size="small" onClick={() => run(async () => saveDocumentDownload(await getTemplateFileApi(t.id), t.fileName))}>{t.fileName}</Button></TableCell>
                <TableCell>{formatDate(t.createdAt)} by {t.createdByName}</TableCell>
                <TableCell><Switch size="small" checked={t.active} inputProps={{ 'aria-label': `${t.name} in use` }} onChange={(e) => { const on = e.target.checked; run(async () => { await switchTemplateApi(t, on); load(); }); }} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows?.length === 0 && <EmptyState title="No templates yet" text="Add your company's SOP or form layout here." />}
      </Paper>
      <Dialog open={!!form} onClose={() => !busy && setForm(null)} maxWidth="xs" fullWidth>
        {form && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Add template</DialogTitle>
            <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
              {saveError && <Alert severity="error">{saveError}</Alert>}
              <TextField size="small" label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} inputProps={{ maxLength: 150 }} />
              <TextField size="small" select label="For" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                <MenuItem value="">All types</MenuItem>
                {types.filter((t) => t.active).map((t) => <MenuItem key={t.code} value={t.code}>{t.name}</MenuItem>)}
              </TextField>
              <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                <Button variant="outlined" component="label">{form.file ? 'Change file' : 'Choose file'}
                  <input hidden type="file" accept=".docx,.xlsx" onChange={(e) => { const file = e.target.files[0]; if (file) setForm((f) => ({ ...f, file, name: f.name || file.name.replace(/\.\w+$/, '') })); }} />
                </Button>
                <Typography variant="body2" color="text.secondary" noWrap>{form.file?.name || 'Word (.docx) or Excel (.xlsx)'}</Typography>
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
              <Button variant="contained" onClick={save} disabled={busy || !form.name.trim() || !form.file}>{busy ? 'Saving…' : 'Add'}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
};

export default AdminDocTemplatesTab;
