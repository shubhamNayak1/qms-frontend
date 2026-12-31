import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Paper, Typography, Button, Alert, Chip, Stack, TextField,
  FormControlLabel, Switch, Divider, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import {
  Email as EmailIcon, Refresh as RefreshIcon, Send as SendIcon,
  Save as SaveIcon, Lock as LockIcon,
} from '@mui/icons-material';
import {
  getSmtpConfigApi, saveSmtpConfigApi, smtpTestSendApi,
} from '../../api/smtpConfigApi';
import { SettingsSkeleton } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';

/*
 * AdminSmtpTab — Phase 4 Stage 8L.
 *
 * Admin surface for the SMTP relay config at /api/v1/admin/smtp.
 *
 *   • host / port / username / password / from-address / from-name
 *   • use_auth / starttls / ssl / is_active toggles
 *   • "Save" upserts the row
 *   • "Send test" dispatches one email via the saved values and
 *     stores the outcome (lastTestAt / lastTestResult) on the row
 *     so the UI shows the latest verification status at a glance.
 *
 * The server never returns the password. Instead it returns a
 * hasPassword boolean + a secretBoxAvailable flag. The password
 * field renders empty + placeholder-only; leaving it blank on save
 * keeps the existing value. Typing a new value replaces it; typing
 * a single space + Clear button clears it. secretBoxAvailable=false
 * disables password edits with a clear warning.
 */

const AdminSmtpTab = () => {
  const { appName } = useAuth();
  const [row, setRow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState('');
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo]   = useState('');
  const [testMsg, setTestMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  // Local form state (merged into row on save)
  const [form, setForm] = useState({
    host: '', port: 587, username: '', password: null,
    fromAddress: '', fromName: '',
    useAuth: true, useStarttls: true, useSsl: false, isActive: false,
  });

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const resp = await getSmtpConfigApi();
      const d = resp?.data?.data || resp?.data || {};
      setRow(d);
      setForm({
        host: d.host || '',
        port: d.port ?? 587,
        username: d.username || '',
        password: null,
        fromAddress: d.fromAddress || '',
        fromName: d.fromName || '',
        useAuth:     d.useAuth !== false,
        useStarttls: d.useStarttls !== false,
        useSsl:      !!d.useSsl,
        isActive:    !!d.isActive,
      });
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Failed to load SMTP config.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setSaving(true); setErr('');
    try {
      await saveSmtpConfigApi(form);
      await load();
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Save failed.');
    } finally { setSaving(false); }
  };

  const openTest = () => {
    setTestResult('');
    setTestTo('');
    setTestMsg('');
    setTestOpen(true);
  };
  const runTest = async () => {
    setTesting(true); setTestResult('');
    try {
      const resp = await smtpTestSendApi({ to: testTo, message: testMsg });
      const outcome = resp?.data?.data || resp?.data?.message || 'Done.';
      setTestResult(String(outcome));
      await load();
    } catch (e) {
      setTestResult('FAILED — ' + (e?.response?.data?.message || e.message));
    } finally { setTesting(false); }
  };

  const secretBoxAvailable = !!row?.secretBoxAvailable;

  return (
    <Box sx={{ p: 2.5 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <EmailIcon color="action" />
        <Typography variant="h6" fontWeight={700}>SMTP relay</Typography>
        {row?.isActive ? <Chip size="small" color="success" label="Active" /> : <Chip size="small" label="Inactive" />}
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Reload"><IconButton onClick={load} disabled={loading}><RefreshIcon /></IconButton></Tooltip>
      </Stack>

      {!secretBoxAvailable && (
        <Alert severity="warning" icon={<LockIcon />} sx={{ mb: 2 }}>
          <Typography variant="body2" fontWeight={600}>Secret key not configured</Typography>
          <Typography variant="caption">
            The server env var <code>QMS_SECRET_KEY</code> (base64, 32 bytes) is not set.
            Non-password fields can still be saved, but attempting to save a password will
            be refused by the backend.
          </Typography>
        </Alert>
      )}

      {err ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert> : null}

      {loading ? (
        <SettingsSkeleton sections={1} rows={6} />
      ) : (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField fullWidth label="Host" value={form.host}
                onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
                placeholder="smtp.example.com" />
              <TextField label="Port" type="number" sx={{ width: 140 }}
                value={form.port ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, port: e.target.value ? Number(e.target.value) : null }))} />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField fullWidth label="Username" value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                autoComplete="off" />
              <TextField fullWidth label="Password" type="password"
                value={form.password ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={row?.hasPassword ? '•••••••• (stored — leave blank to keep)' : 'Not set'}
                autoComplete="new-password"
                disabled={!secretBoxAvailable}
                helperText={row?.hasPassword
                  ? 'Leave blank to keep the stored password; type a new value to replace it.'
                  : (secretBoxAvailable ? 'Type a password to store it (AES-GCM encrypted at rest).'
                                        : 'Password edits disabled — secret key missing.')} />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField fullWidth label="From address" value={form.fromAddress}
                onChange={(e) => setForm((f) => ({ ...f, fromAddress: e.target.value }))}
                placeholder="no-reply@baserastech.com" />
              <TextField fullWidth label="From name" value={form.fromName}
                onChange={(e) => setForm((f) => ({ ...f, fromName: e.target.value }))}
                placeholder={appName} />
            </Stack>

            <Divider />

            <Stack direction="row" flexWrap="wrap" spacing={2}>
              <FormControlLabel control={<Switch checked={form.useAuth}
                onChange={(_e, v) => setForm((f) => ({ ...f, useAuth: v }))} />}
                label="Auth" />
              <FormControlLabel control={<Switch checked={form.useStarttls}
                onChange={(_e, v) => setForm((f) => ({ ...f, useStarttls: v }))} />}
                label="STARTTLS" />
              <FormControlLabel control={<Switch checked={form.useSsl}
                onChange={(_e, v) => setForm((f) => ({ ...f, useSsl: v }))} />}
                label="SSL" />
              <FormControlLabel control={<Switch checked={form.isActive}
                onChange={(_e, v) => setForm((f) => ({ ...f, isActive: v }))} />}
                label="Active (ready for runtime)" />
            </Stack>

            {row?.lastTestAt && (
              <Alert severity={row.lastTestResult?.startsWith('OK') ? 'success' : 'warning'}>
                <Typography variant="caption" display="block">
                  Last test: {new Date(row.lastTestAt).toLocaleString()}
                </Typography>
                <Typography variant="body2">{row.lastTestResult}</Typography>
              </Alert>
            )}

            <Stack direction="row" spacing={2}>
              <Button startIcon={<SaveIcon />} variant="contained"
                onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
              <Button startIcon={<SendIcon />} variant="outlined"
                onClick={openTest}
                disabled={!row?.host}>
                Send test email
              </Button>
            </Stack>

            {row?.updatedAt && (
              <Typography variant="caption" color="text.secondary">
                Last saved {new Date(row.updatedAt).toLocaleString()} by {row.updatedBy || '—'}
              </Typography>
            )}
          </Stack>
        </Paper>
      )}

      <Dialog open={testOpen} onClose={() => setTestOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Send test email</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="To" value={testTo} required
              onChange={(e) => setTestTo(e.target.value)} fullWidth
              placeholder="you@example.com" />
            <TextField label="Message (optional)" value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)} fullWidth multiline minRows={3}
              placeholder="Leave blank for a default connectivity-test body." />
            {testResult && (
              <Alert severity={testResult.startsWith('OK') ? 'success' : 'error'}>
                {testResult}
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTestOpen(false)} disabled={testing}>Close</Button>
          <Button variant="contained" onClick={runTest} disabled={testing || !testTo}>
            {testing ? 'Sending…' : 'Send'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminSmtpTab;
