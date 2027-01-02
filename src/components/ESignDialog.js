import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Button, Alert, Typography, Box, Stack, Chip,
} from '@mui/material';
import { Lock as LockIcon } from '@mui/icons-material';
import { eSignApi } from '../api/authApi';
import { setSignature } from '../api/esignSession';
import { useAuth } from '../store/AuthContext';
import useResponsiveDialog from '../hooks/useResponsiveDialog';

/**
 * 21 CFR Part 11 e-signature confirmation dialog (Round-2 E3).
 *
 *  Renders a modal prompting the user to re-enter their password. On submit
 *  it POSTs /api/v1/auth/e-sign with { username, password, meaning } — the
 *  server verifies the password against the logged-in user and writes an
 *  audit-log entry. On 2xx success we invoke `onSigned()`; the caller then
 *  fires the actual workflow API call (Submit / Approve / Reject / Resend /
 *  Close).
 *
 *  Props
 *    open       — visibility
 *    onClose    — close dialog without signing
 *    onSigned   — async callback fired AFTER the server accepts the signature.
 *                  Caller does the actual workflow transition inside this.
 *    meaning    — short plain-English description of what is being signed.
 *                  Shown on the dialog AND sent to the server for audit log.
 *    recordRef  — optional record reference (e.g. CC-202401-0023) shown
 *                  beneath the meaning for context.
 *    actionLabel — optional short label for the action button (e.g. "Approve",
 *                  "Resend"). Defaults to "Sign &amp; continue".
 */
const ESignDialog = ({
  open,
  onClose,
  onSigned,
  meaning,
  recordRef,
  actionLabel = 'Sign & continue',
  defaultReason = '',
}) => {
  const { user } = useAuth();
  const dlg = useResponsiveDialog();
  const [password, setPassword] = useState('');
  const [comment, setComment]   = useState('');
  const [busy, setBusy]         = useState(false);
  const [error, setError]       = useState(null);

  // Reset state every time the dialog opens fresh
  useEffect(() => {
    if (open) {
      setPassword('');
      setComment(defaultReason || '');
      setError(null);
      setBusy(false);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const username = user?.username || user?.email || '';

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!password) return;
    setBusy(true); setError(null);
    try {
      const res = await eSignApi({
        username,
        password,
        meaning: (meaning || 'Workflow transition').slice(0, 200),
        // 21 CFR Part 11 — password only. A reason the user already gave on
        // the page (void reason, workflow remark) goes to the audit trail.
        comment: comment.trim() || undefined,
      });
      // Token the change request carries (X-ESign-Token); see api/esignSession.
      const d = res?.data?.data;
      setSignature(d?.signatureToken, d?.expiresInSeconds, password);
      // success — hand the password + comment up to the caller.
      // Callers that pipe the signed workflow call into a single server-side
      // transition (which re-checks the password and writes the dedicated
      // qms_esignatures row) need both; the ones that don't just ignore it.
      await onSigned?.(password, comment.trim() || null);
    } catch (err) {
      const said = err?.response?.data?.message || err?.response?.data?.error;
      setError(!err?.response?.status ? `${said || 'The server can’t be reached.'} Nothing was saved.`
        : /JWT|Authentication required/i.test(said || '') ? 'Your session has ended. Sign in again. Nothing was saved.'
        : said || 'The signature was not accepted. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth {...dlg}
            PaperProps={{ component: 'form', autoComplete: 'off',
                          onSubmit: handleSubmit }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <LockIcon fontSize="small" color="primary" />
        Electronic Signature
      </DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        <Alert severity="info" sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            <strong>{user?.testedBy ? `Testing as ${user.name}: sign with the password of ${user.testedBy}.`
              : 'Re-enter your password to electronically sign this action.'}</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            21 CFR Part 11 — the signature is logged on the audit trail with
            your user ID, timestamp, and the meaning shown below.
          </Typography>
        </Alert>

        {meaning && (
          <Box sx={{ mb: 2, p: 1.5, bgcolor: 'grey.50', borderRadius: 1.5,
                    border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0.4 }}>
              SIGNING FOR
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.4 }}>{meaning}</Typography>
            {recordRef && (
              <Stack direction="row" spacing={1} sx={{ mt: 0.8 }}>
                <Chip size="small" label={recordRef} />
              </Stack>
            )}
          </Box>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <TextField
          label="User ID" fullWidth value={username} disabled
          sx={{ mb: 2 }}
          helperText={user?.testedBy ? 'The person you are testing as' : 'Locked to the logged-in user'}
        />
        <TextField
          label={user?.testedBy ? `Password of ${user.testedBy}` : 'Password'} type="password" required fullWidth autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          /* Round-N (2026-07-04) tester CC-Point-2 · Issue 8: Chrome was
             offering to save the password every time the user e-signed a
             workflow transition. E-signature re-auth is a per-action
             affirmation, not a "sign-in", so pretend this is a
             new-password field. Combined with the form-level
             autoComplete="off" and readOnly-on-focus hack below, Chrome
             stops suggesting saved passwords and stops offering to
             persist this one. */
          inputProps={{
            autoComplete: 'new-password',
            'data-lpignore': 'true',    // hint for LastPass
            'data-form-type': 'other',  // hint for 1Password
          }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" color="primary"
                disabled={busy || !password}>
          {busy ? 'Verifying…' : actionLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ESignDialog;
