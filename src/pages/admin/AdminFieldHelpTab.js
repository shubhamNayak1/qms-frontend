import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Switch, FormControlLabel,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  AddCircleOutline as AddIcon,
  Edit as EditIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
} from '@mui/icons-material';
import {
  listFieldHelpApi, saveFieldHelpApi,
} from '../../api/fieldHelpApi';
import { invalidateFieldHelp } from '../../hooks/useFieldHelp';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 9F — Admin tab for field help text.
 *
 * Pick a module from the dropdown → the rows for that module show
 * with their current help text. Edit, Add, or Disable individual
 * rows. Every save busts the matching module's in-memory cache so
 * open QMS pages pick up the new text on next remount.
 *
 * Only SUPER_ADMIN / QA_MANAGER / QA_HEAD reach this surface server-
 * side; non-privileged users see a 403 inline if they URL-hack.
 */

// Known modules — a module list isn't stored server-side so this
// dropdown is the canonical list. Admin can still invent a new module
// value from the Add dialog by typing a new string.
const KNOWN_MODULES = ['COMMON', 'CAPA', 'DEVIATION', 'INCIDENT', 'CHANGE_CONTROL', 'MARKET_COMPLAINT'];

const emptyForm = (module) => ({
  id: null, module, fieldKey: '', label: '', helpText: '', sortOrder: 0, enabled: true,
});

const AdminFieldHelpTab = () => {
  const [moduleFilter, setModuleFilter] = useState('COMMON');
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [dialog, setDialog]   = useState(null); // form object
  const [saving, setSaving]   = useState(false);
  const [saveErr, setSaveErr] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listFieldHelpApi();
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load field help.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const modulesInData = useMemo(() => {
    const s = new Set(KNOWN_MODULES);
    rows.forEach((r) => s.add(r.module));
    return Array.from(s);
  }, [rows]);

  const filtered = useMemo(
    () => rows
      .filter((r) => r.module === moduleFilter)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.fieldKey.localeCompare(b.fieldKey)),
    [rows, moduleFilter],
  );

  const openAdd  = () => { setSaveErr(null); setDialog(emptyForm(moduleFilter)); };
  const openEdit = (row) => { setSaveErr(null); setDialog({ ...row }); };

  const submit = async () => {
    if (!dialog) return;
    if (!dialog.module?.trim()) { setSaveErr('Module is required.'); return; }
    if (!dialog.fieldKey?.trim()) { setSaveErr('Field key is required.'); return; }
    if (!dialog.helpText?.trim()) { setSaveErr('Help text is required.'); return; }
    setSaving(true); setSaveErr(null);
    try {
      await saveFieldHelpApi({
        ...dialog,
        module: dialog.module.trim().toUpperCase(),
        fieldKey: dialog.fieldKey.trim(),
      });
      invalidateFieldHelp(dialog.module.trim().toUpperCase());
      setDialog(null);
      await refresh();
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Save failed.');
    } finally { setSaving(false); }
  };

  // Field help is never deleted: it is switched off and can be switched back on.
  const onToggle = async (row) => {
    const turnOff = !!row.enabled;
    if (turnOff && !window.confirm(`Disable "${row.module} · ${row.fieldKey}"? The help text stops showing; you can enable it again later.`)) return;
    try {
      await saveFieldHelpApi({ ...row, enabled: !turnOff });
      invalidateFieldHelp(row.module);
      await refresh();
    } catch (err) { setError(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.')); }
  };

  return (
    <Box>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700}>Field Help Text</Typography>
        <Chip label="QA_MANAGER or above" size="small" variant="outlined" color="primary" />
        <Box sx={{ flex: 1 }} />
        <TextField
          select size="small" label="Module"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          {modulesInData.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
        </TextField>
        <Tooltip title="Refresh"><IconButton onClick={refresh}><RefreshIcon /></IconButton></Tooltip>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>New field</Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        These tooltips appear inside each QMS form. Edits take effect on the next page remount —
        open tabs pick up new text without a full reload. "COMMON" fields appear across every QMS
        module (title, priority, description, …); module-specific rows override a COMMON row with
        the same field key.
      </Typography>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Order</TableCell>
              <TableCell>Field key</TableCell>
              <TableCell>Label</TableCell>
              <TableCell>Help text</TableCell>
              <TableCell>Enabled</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && <SkeletonTableRows rows={5} cols={6} />}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={6} align="center">
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  No help text registered for {moduleFilter} yet. Click "New field" to add one.
                </Typography>
              </TableCell></TableRow>
            )}
            {filtered.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell>{r.sortOrder}</TableCell>
                <TableCell><code>{r.fieldKey}</code></TableCell>
                <TableCell>{r.label || <em>—</em>}</TableCell>
                <TableCell sx={{ maxWidth: 480 }}>
                  <Typography variant="body2" sx={{
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }} title={r.helpText}>
                    {r.helpText}
                  </Typography>
                </TableCell>
                <TableCell>
                  {r.enabled
                    ? <Chip size="small" color="success" label="live" />
                    : <Chip size="small" variant="outlined" label="disabled" />}
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => openEdit(r)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={r.enabled ? 'Disable' : 'Enable'}>
                    <IconButton size="small" color={r.enabled ? 'error' : 'success'} onClick={() => onToggle(r)}
                                aria-label={`${r.enabled ? 'Disable' : 'Enable'} ${r.module} ${r.fieldKey}`}>
                      {r.enabled ? <DisableIcon fontSize="small" /> : <EnableIcon fontSize="small" />}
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
        <DialogTitle>{dialog?.id ? 'Edit field help' : 'New field help'}</DialogTitle>
        <DialogContent>
          {dialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Module" fullWidth required
                  value={dialog.module}
                  onChange={(e) => setDialog({ ...dialog, module: e.target.value.toUpperCase() })}
                  helperText="UPPER_SNAKE — e.g. CAPA, DEVIATION, COMMON"
                />
                <TextField
                  label="Field key" fullWidth required
                  value={dialog.fieldKey}
                  onChange={(e) => setDialog({ ...dialog, fieldKey: e.target.value })}
                  disabled={!!dialog.id}
                  helperText={dialog.id ? 'Cannot be renamed' : 'lower_snake — e.g. title, batch_number'}
                />
              </Stack>
              <TextField
                label="Label (optional display name)" fullWidth
                value={dialog.label || ''}
                onChange={(e) => setDialog({ ...dialog, label: e.target.value })}
              />
              <TextField
                label="Help text" fullWidth required multiline minRows={3}
                value={dialog.helpText}
                onChange={(e) => setDialog({ ...dialog, helpText: e.target.value })}
                helperText="Shown as the tooltip under the field. Keep it to 1–2 lines."
              />
              <Stack direction="row" spacing={2} alignItems="center">
                <TextField
                  type="number" label="Order" sx={{ width: 120 }}
                  value={dialog.sortOrder}
                  onChange={(e) => setDialog({ ...dialog, sortOrder: Number(e.target.value) || 0 })}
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

export default AdminFieldHelpTab;
