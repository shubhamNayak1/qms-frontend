import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Alert, Stack, Table, TableRow,
  TableCell, TableBody, Switch, Tooltip, Chip,
  IconButton, Divider, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import {
  NotificationsActive as BellIcon, Refresh as RefreshIcon,
  Inbox as InboxIcon, Schedule as DigestIcon,
} from '@mui/icons-material';
import {
  myNotifyPrefsApi, setMyNotifyPrefApi, myDeliveryLogApi,
  myDigestApi, setMyDigestApi,
} from '../../api/notifyPrefApi';
import { RowsSkeleton } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';

/*
 * NotificationPreferencesPage — Phase 4 Stage 8K.
 *
 * Per-event opt-in / opt-out for the signed-in user. The server stores
 * rows only for explicit opt-outs; absence of a row means "default-on"
 * — the event fires. This page enumerates the known event codes
 * (seeded with the backend templates), merges them with the user's
 * opt-out rows, and lets the user toggle each one. A side panel shows
 * the user's recent email delivery log for context.
 */

const OUTCOME = { SENT: 'Sent', FAILED: 'Failed', SKIPPED_DISABLED: 'Switched off', SKIPPED_DIGEST: 'In the next digest', SKIPPED_NO_RECIPIENT: 'No address', SKIPPED_NO_SERVER: 'Not sent: no mail server' };
const EVENTS = [
  // Workflow
  { code: 'RECORD_ACTION_NEEDED',       label: 'Record waits for you',        group: 'Workflow',
    help: 'A record reached a step that you can take, or asks your department for a comment or a file.' },
  { code: 'RECORD_STATUS_CHANGED',      label: 'Record status changed',       group: 'Workflow',
    help: 'A record you raised, or that is assigned to you, moved to another step.' },
  { code: 'RECORD_DUE_SOON',            label: 'Record due soon',             group: 'Workflow',
    help: '7, 3 and 1 days before the target date of a record that waits for you.' },
  { code: 'RECORD_OVERDUE_ESCALATION',  label: 'Record overdue (escalation)', group: 'Workflow',
    help: 'The day after the target date and then weekly: a record that waits for you, or belongs to your department.' },
  { code: 'RECORD_DUTY',                label: 'Notice, report or temporary change due', group: 'Workflow',
    help: 'A customer or an authority has to be told of a change or a complaint, or a temporary change ends.' },
  { code: 'QUALITY_DUE',                label: 'Quality dates',               group: 'Workflow',
    help: 'Effectiveness checks, action plans, audit findings, calibration, maintenance, supplier qualification, risk reviews and outside certificates that are near or late, in one mail a day.' },
  { code: 'COMMENT_MENTION',            label: 'You were @-mentioned',        group: 'Workflow',
    help: 'Fires when someone @-mentions your username in a comment.' },
  // Documents
  { code: 'DOCUMENT_ACTION',            label: 'Document needs you',          group: 'Documents',
    help: 'Approval requests, documents ready to become effective, periodic reviews, expiry dates and new versions to read.' },
  { code: 'DOCUMENT_STATUS',            label: 'Document status changed',     group: 'Documents',
    help: 'Your document was approved, returned, made effective or expired, or you became its owner.' },
  // Training
  { code: 'TRAINING_ASSIGNED',          label: 'Training assigned',           group: 'Training',
    help: 'A training was assigned to you, or you have to do one again.' },
  { code: 'TRAINING_DUE_SOON',          label: 'Training due soon',           group: 'Training',
    help: '7, 3 and 1 days before a training is due, and 30 and 7 days before a certificate runs out.' },
  { code: 'TRAINING_OVERDUE',           label: 'Training overdue',            group: 'Training',
    help: 'The day after the due date and then weekly. Heads of a department also hear about their people.' },
  { code: 'TRAINING_CHECK',             label: 'Training to check',           group: 'Training',
    help: 'A practical check, an HR review or a QA approval of a training waits for you, or a check showed that you need more practice.' },
  // Auth
  { code: 'PASSWORD_EXPIRING',          label: 'Password expiring',           group: 'Account',
    help: 'Warning window before your password expires.' },
  { code: 'NEW_DEVICE_SIGN_IN',         label: 'New device sign-in',          group: 'Account',
    help: 'Fires when your account signs in from an unrecognised device.' },
  { code: 'ACCOUNT_LOCKED',             label: 'Account locked',              group: 'Account',
    help: 'Fires when your account is locked by failed logins.' },
];

const NotificationPreferencesPage = () => {
  const { hasArea } = useAuth();
  const events = EVENTS.filter((e) => hasArea(e.code));
  const groups = Array.from(new Set(events.map((e) => e.group)));
  const [prefs, setPrefs]       = useState([]); // server rows
  const [log, setLog]           = useState([]);
  const [digest, setDigest]     = useState('IMMEDIATE');
  const [savingDigest, setSavingDigest] = useState(false);
  const [loading, setLoading]   = useState(true);
  const [savingCode, setSavingCode] = useState(null);
  const [err, setErr]           = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const [p, l, d] = await Promise.all([
        myNotifyPrefsApi(), myDeliveryLogApi(), myDigestApi(),
      ]);
      setPrefs(p?.data?.data || p?.data || []);
      setLog((l?.data?.data || l?.data || []).slice(0, 20));
      const freq = d?.data?.data?.frequency || d?.data?.frequency || 'IMMEDIATE';
      setDigest(freq);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Failed to load preferences.');
    } finally { setLoading(false); }
  }, []);

  const changeDigest = async (_e, next) => {
    if (!next || next === digest) return;
    setSavingDigest(true); setErr('');
    try {
      await setMyDigestApi({ frequency: next });
      setDigest(next);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Save failed.');
    } finally { setSavingDigest(false); }
  };

  useEffect(() => { load(); }, [load]);

  const byCode = useMemo(() => {
    const m = new Map();
    prefs.forEach((p) => m.set(p.eventCode, p));
    return m;
  }, [prefs]);

  // Absent row = ON. Only explicit enabled=false means OFF.
  const isEnabled = (code) => {
    const row = byCode.get(code);
    if (!row) return true;
    return row.enabled !== false;
  };

  const toggle = async (code, next) => {
    setSavingCode(code); setErr('');
    try {
      const resp = await setMyNotifyPrefApi({ eventCode: code, enabled: next });
      const saved = resp?.data?.data || resp?.data;
      if (saved && saved.eventCode) {
        setPrefs((cur) => {
          const idx = cur.findIndex((p) => p.eventCode === code);
          if (idx === -1) return [...cur, saved];
          const copy = cur.slice();
          copy[idx] = saved;
          return copy;
        });
      } else {
        await load();
      }
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Save failed.');
    } finally { setSavingCode(null); }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <BellIcon color="action" />
        <Typography variant="h5" fontWeight={700}>Notification preferences</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Reload"><IconButton onClick={load} disabled={loading}><RefreshIcon /></IconButton></Tooltip>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Toggle individual events. Unlisted events stay on by default; only
        explicit opt-outs are stored. Workflow emails that drive compliance
        (overdue escalation) cannot be disabled for other people — this
        page only affects the mail your own account receives.
      </Typography>

      {err ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert> : null}

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <DigestIcon color="action" />
            <Typography variant="subtitle2" fontWeight={700}>Delivery cadence</Typography>
          </Stack>
          <ToggleButtonGroup
            value={digest}
            exclusive
            size="small"
            onChange={changeDigest}
            disabled={savingDigest || loading}
          >
            <ToggleButton value="IMMEDIATE">Immediate</ToggleButton>
            <ToggleButton value="DAILY">Daily digest</ToggleButton>
            <ToggleButton value="WEEKLY">Weekly digest</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            Immediate sends every event right away. Daily / weekly
            bundles them into one email at 08:00 Asia/Kolkata
            (Mondays for weekly). Per-event opt-outs below still apply.
          </Typography>
        </Stack>
      </Paper>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <Paper variant="outlined" sx={{ flex: 2 }}>
          {loading ? (
            <Box sx={{ px: 2 }}><RowsSkeleton rows={8} /></Box>
          ) : (
            <>
              {groups.map((grp) => (
                <Box key={grp}>
                  <Box sx={{ px: 2, pt: 2 }}>
                    <Typography variant="overline" color="text.secondary">{grp}</Typography>
                  </Box>
                  <Table size="small">
                    <TableBody>
                      {events.filter((e) => e.group === grp).map((e) => {
                        const enabled = isEnabled(e.code);
                        return (
                          <TableRow key={e.code}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>{e.label}</Typography>
                              <Typography variant="caption" color="text.secondary">{e.help}</Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Stack direction="row" alignItems="center" spacing={1} justifyContent="flex-end">
                                <Chip
                                  size="small"
                                  label={enabled ? 'ON' : 'OFF'}
                                  color={enabled ? 'success' : 'default'}
                                />
                                <Switch
                                  checked={enabled}
                                  onChange={(_e, v) => toggle(e.code, v)}
                                  disabled={savingCode === e.code}
                                />
                              </Stack>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  <Divider />
                </Box>
              ))}
            </>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ flex: 1, p: 2, minWidth: 260 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
            <InboxIcon color="action" />
            <Typography variant="subtitle2" fontWeight={700}>Recent emails</Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Your last 20 delivery-log entries. Rows show the template
            code, outcome, and when it was dispatched.
          </Typography>
          <Divider sx={{ my: 1 }} />
          {loading ? <RowsSkeleton rows={4} /> : log.length === 0 ? (
            <Typography variant="body2" color="text.secondary">No recent notifications.</Typography>
          ) : (
            <Stack spacing={1}>
              {log.map((r) => (
                <Box key={r.id}>
                  <Typography variant="body2" fontWeight={600} noWrap>
                    {r.templateCode}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block" noWrap>
                    {r.subject || '—'}
                  </Typography>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                    <Chip size="small"
                      label={OUTCOME[r.outcome] || r.outcome}
                      color={r.outcome === 'FAILED' ? 'error'
                           : r.outcome === 'SKIPPED_DISABLED' ? 'warning'
                           : r.outcome === 'SKIPPED_DIGEST' ? 'info'
                           : r.outcome === 'SENT' ? 'success' : 'default'} />
                    <Typography variant="caption" color="text.secondary">
                      {r.dispatchedAt ? new Date(r.dispatchedAt).toLocaleString() : ''}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}
        </Paper>
      </Stack>
    </Box>
  );
};

export default NotificationPreferencesPage;
