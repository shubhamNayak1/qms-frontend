import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, FormControlLabel, Switch,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  AddCircleOutline as AddIcon,
  Edit as EditIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import {
  listPdfTemplatesApi, savePdfTemplateApi, deletePdfTemplateApi,
} from '../../api/pdfTemplateApi';

/**
 * Phase 4 Stage 9G — Admin PDF template editor.
 *
 * Each row is one module's PDF chrome: cover title / subtitle,
 * page header line, footer line, and an "include cover page"
 * toggle. QMS PDF writers consult this at render time via the
 * backend PdfTemplateService; editing here changes the next
 * generated PDF without a redeploy.
 *
 * COMMON acts as the fallback when a recordType has no row of
 * its own. Deleting the COMMON row is allowed but the server's
 * SAFE_DEFAULT then kicks in — PDFs stay generatable either way.
 */

const KNOWN_MODULES = ['COMMON', 'CAPA', 'DEVIATION', 'INCIDENT', 'CHANGE_CONTROL', 'MARKET_COMPLAINT'];

const emptyForm = () => ({
  id: null, module: '', coverTitle: '', coverSubtitle: '',
  headerLine: '', footerLine: '', includeCover: false, enabled: true,
});

const AdminPdfTemplateTab = () => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [dialog, setDialog]   = useState(null);
  const [saving, setSaving]   = useState(false);
  const [saveErr, setSaveErr] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listPdfTemplatesApi();
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load PDF templates.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => a.module.localeCompare(b.module)),
    [rows],
  );

  const openAdd  = () => { setSaveErr(null); setDialog(emptyForm()); };
  const openEdit = (r) => { setSaveErr(null); setDialog({ ...r }); };

  const submit = async () => {
    if (!dialog) return;
    if (!dialog.module?.trim()) { setSaveErr('Module is required.'); return; }
    setSaving(true); setSaveErr(null);
    try {
      await savePdfTemplateApi({ ...dialog, module: dialog.module.trim().toUpperCase() });
      setDialog(null);
      await refresh();
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Save failed.');
    } finally { setSaving(false); }
  };

  const onDelete = async (r) => {
    if (!window.confirm(`Delete PDF template for "${r.module}"?`)) return;
    try {
      await deletePdfTemplateApi(r.id);
      await refresh();
    } catch (err) { setError(err.response?.data?.message || 'Delete failed.'); }
  };

  return (
    <Box>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700}>PDF Templates</Typography>
        <Chip label="QA_MANAGER or above" size="small" variant="outlined" color="primary" />
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Refresh"><IconButton onClick={refresh}><RefreshIcon /></IconButton></Tooltip>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>New template</Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        One row per QMS module. Editing here changes the next generated PDF (change-log, summary and grid
        exports) immediately — no redeploy. <strong>COMMON</strong> is the fallback for modules without
        their own row. When "Include cover" is on, the generated PDF starts with a centred cover page
        (title + subtitle) before the first data table.
      </Typography>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Module</TableCell>
              <TableCell>Cover title</TableCell>
              <TableCell>Header line</TableCell>
              <TableCell>Footer line</TableCell>
              <TableCell>Cover?</TableCell>
              <TableCell>Enabled</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={7}>
                <Typography variant="body2" color="text.secondary">Loading…</Typography>
              </TableCell></TableRow>
            )}
            {!loading && sorted.length === 0 && (
              <TableRow><TableCell colSpan={7} align="center">
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  No PDF templates yet. Click "New template" to add one.
                </Typography>
              </TableCell></TableRow>
            )}
            {sorted.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><strong>{r.module}</strong></TableCell>
                <TableCell>{r.coverTitle || <em>—</em>}</TableCell>
                <TableCell>{r.headerLine || <em>—</em>}</TableCell>
                <TableCell sx={{ maxWidth: 360 }}>
                  <Typography variant="body2" sx={{
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }} title={r.footerLine || ''}>
                    {r.footerLine || <em>—</em>}
                  </Typography>
                </TableCell>
                <TableCell>
                  {r.includeCover ? <Chip size="small" color="primary" label="yes" />
                                   : <Chip size="small" variant="outlined" label="no" />}
                </TableCell>
                <TableCell>
                  {r.enabled ? <Chip size="small" color="success" label="live" />
                             : <Chip size="small" variant="outlined" label="disabled" />}
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => openEdit(r)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton size="small" color="error" onClick={() => onDelete(r)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* Add / Edit dialog */}
      <Dialog open={!!dialog} onClose={() => !saving && setDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{dialog?.id ? `Edit ${dialog.module}` : 'New PDF template'}</DialogTitle>
        <DialogContent>
          {dialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                select={!dialog.id}
                label="Module" fullWidth required
                value={dialog.module}
                onChange={(e) => setDialog({ ...dialog, module: e.target.value.toUpperCase() })}
                disabled={!!dialog.id}
                helperText={dialog.id ? 'Cannot be changed on an existing row' : 'Pick a known module or type a new one'}
              >
                {!dialog.id && KNOWN_MODULES.map((m) =>
                  <MenuItem key={m} value={m}>{m}</MenuItem>
                )}
              </TextField>
              <TextField
                label="Cover title" fullWidth
                value={dialog.coverTitle || ''}
                onChange={(e) => setDialog({ ...dialog, coverTitle: e.target.value })}
                helperText="Large centred text on the cover page (if enabled)."
              />
              <TextField
                label="Cover subtitle" fullWidth
                value={dialog.coverSubtitle || ''}
                onChange={(e) => setDialog({ ...dialog, coverSubtitle: e.target.value })}
                helperText='Secondary line under the title. Typically "Confidential — internal use only" or similar.'
              />
              <TextField
                label="Page header line" fullWidth
                value={dialog.headerLine || ''}
                onChange={(e) => setDialog({ ...dialog, headerLine: e.target.value })}
                helperText="Small italic line above the report title on every content page."
              />
              <TextField
                label="Footer line" fullWidth multiline minRows={2}
                value={dialog.footerLine || ''}
                onChange={(e) => setDialog({ ...dialog, footerLine: e.target.value })}
                helperText="Grey centred text at the bottom of the last content page."
              />
              <Stack direction="row" spacing={3}>
                <FormControlLabel
                  control={<Switch checked={!!dialog.includeCover}
                    onChange={(e) => setDialog({ ...dialog, includeCover: e.target.checked })} />}
                  label="Include cover page"
                />
                <FormControlLabel
                  control={<Switch checked={!!dialog.enabled}
                    onChange={(e) => setDialog({ ...dialog, enabled: e.target.checked })} />}
                  label="Enabled"
                />
              </Stack>
              {saveErr && <Alert severity="error">{saveErr}</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminPdfTemplateTab;
