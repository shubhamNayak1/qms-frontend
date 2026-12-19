import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Paper, Typography, Button, Alert, Stack, Table, TableHead,
  TableRow, TableCell, TableBody, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';
import { Edit as EditIcon, Refresh as RefreshIcon, Lock as LockIcon } from '@mui/icons-material';
import {
  listSecuritySettingsApi,
  saveSecuritySettingApi,
} from '../../api/securitySettingsApi';
import { RowsSkeleton } from '../../components/ui';

/*
 * AdminSecuritySettingsTab — Phase 4 Stage 8J.
 *
 * Exposes the Stage 3D admin-tunable security settings: CAPTCHA
 * threshold (captcha_after_failed_attempts), lockout threshold +
 * window, password expiry + warn, min username length, idle timeout.
 *
 * The backend returns rows that exist in the DB; keys not yet in the
 * DB fall back to class-constant defaults on the server. To let the
 * admin see and edit the full list (whether saved or defaulted), we
 * union the server rows with the known-key catalogue and seed
 * placeholder rows for anything missing.
 */

const KNOWN_KEYS = [
  { key: 'captcha_after_failed_attempts',    label: 'CAPTCHA threshold',          unit: 'failed attempts', range: '1..100',   help: 'Show CAPTCHA after N consecutive failed logins.' },
  { key: 'failed_login_lockout_threshold',   label: 'Lockout threshold',          unit: 'failed attempts', range: '2..100',   help: 'Lock the account after N consecutive failed logins.' },
  { key: 'failed_login_lockout_minutes',     label: 'Lockout window',             unit: 'minutes',         range: '1..1440',  help: 'Minutes to keep a locked account locked.' },
  { key: 'password_expiry_days',             label: 'Password expiry',            unit: 'days',            range: '7..3650',  help: 'Days before a password must be changed.' },
  { key: 'password_expiry_warn_days',        label: 'Expiry warning window',      unit: 'days',            range: '0..365',   help: 'Days of warning before a password expires.' },
  { key: 'min_username_length',              label: 'Minimum username length',    unit: 'characters',      range: '3..50',    help: 'Rejects shorter usernames at create / rename time.' },
  { key: 'session_idle_minutes',             label: 'Session idle timeout',       unit: 'minutes',         range: '1..1440',  help: 'Signs the user out after this many idle minutes.' },
];

const AdminSecuritySettingsTab = () => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);   // row object being edited
  const [editValue, setEditValue] = useState(''); // dialog input
  const [saving, setSaving]       = useState(false);
  const [err, setErr]             = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const resp = await listSecuritySettingsApi();
      const server = resp?.data?.data || resp?.data || [];
      const byKey = new Map(server.map((r) => [r.settingKey, r]));
      const unioned = KNOWN_KEYS.map((meta) => ({
        ...meta,
        settingKey:   meta.key,
        settingValue: byKey.get(meta.key)?.settingValue ?? '—',
        updatedAt:    byKey.get(meta.key)?.updatedAt    ?? null,
        isDbRow:      byKey.has(meta.key),
      }));
      setRows(unioned);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Failed to load security settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openEdit = (row) => {
    setEditing(row);
    setEditValue(row.settingValue === '—' ? '' : String(row.settingValue));
  };
  const closeEdit = () => { setEditing(null); setEditValue(''); };

  const save = async () => {
    if (!editing) return;
    const trimmed = (editValue || '').trim();
    if (!trimmed) { setErr('Value is required.'); return; }
    if (!/^-?\d+$/.test(trimmed)) { setErr('Value must be an integer.'); return; }
    setSaving(true); setErr('');
    try {
      await saveSecuritySettingApi({
        settingKey:   editing.settingKey,
        settingValue: trimmed,
        label:        editing.label,
        description:  editing.help,
      });
      closeEdit();
      await load();
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ p: 2.5 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <LockIcon color="action" />
        <Typography variant="h6" fontWeight={700}>Security settings</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Reload">
          <IconButton onClick={load} disabled={loading}><RefreshIcon /></IconButton>
        </Tooltip>
      </Stack>

      {err ? <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert> : null}

      <Paper variant="outlined">
        {loading ? (
          <Box sx={{ px: 2 }}><RowsSkeleton rows={6} /></Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Setting</TableCell>
                <TableCell>Current value</TableCell>
                <TableCell>Range</TableCell>
                <TableCell>Description</TableCell>
                <TableCell align="right">Edit</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.settingKey}>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{r.label}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.settingKey}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {r.settingValue}{r.settingValue !== '—' ? ` ${r.unit}` : ''}
                    </Typography>
                    {!r.isDbRow && (
                      <Typography variant="caption" color="text.secondary">
                        (default — not yet saved)
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell><Typography variant="caption">{r.range}</Typography></TableCell>
                  <TableCell><Typography variant="caption">{r.help}</Typography></TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => openEdit(r)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Dialog open={!!editing} onClose={closeEdit} maxWidth="xs" fullWidth>
        <DialogTitle>Edit {editing?.label}</DialogTitle>
        <DialogContent>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
            Range: {editing?.range} — unit: {editing?.unit}
          </Typography>
          <TextField
            autoFocus
            fullWidth
            label="Value"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
          />
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            {editing?.help}
          </Typography>
          {err ? <Alert severity="error" sx={{ mt: 2 }}>{err}</Alert> : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEdit} disabled={saving}>Cancel</Button>
          <Button onClick={save} variant="contained" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminSecuritySettingsTab;
