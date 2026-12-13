import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, IconButton, MenuItem, Paper, Stack, Tab, Table,
  TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon, Close as CloseIcon, Refresh as RefreshIcon, Cancel as RevokeIcon,
} from '@mui/icons-material';
import {
  createDelegationApi, myIncomingDelegationsApi, myOutgoingDelegationsApi,
  revokeDelegationApi,
} from '../../api/delegationApi';
import { getUsersApi } from '../../api/userApi';
import { useAuth } from '../../store/AuthContext';

/**
 * Phase 4 Stage 7N — Delegation (Out-of-Office) UI.
 *
 * Self-service page: each user manages their own outgoing delegations
 * and sees incoming ones (work they've been asked to cover).
 *
 * Status is server-managed:
 *   SCHEDULED → ACTIVE (at startAt) → EXPIRED (at endAt)
 *   any state → REVOKED via the explicit action.
 *
 * Scope filters which flows get re-routed:
 *   ALL / APPROVALS / TASKS.
 */

const SCOPES = [
  { value: 'ALL',       label: 'All — approvals + tasks' },
  { value: 'APPROVALS', label: 'Approvals only' },
  { value: 'TASKS',     label: 'Tasks only' },
];

const statusColor = (s) => ({
  SCHEDULED: 'info',
  ACTIVE:    'success',
  EXPIRED:   'default',
  REVOKED:   'warning',
}[s] || 'default');

// ── Shared user name cache (same approach as Stage 7M) ───────────────
const useUserMap = () => {
  const [map, setMap] = useState({});
  useEffect(() => {
    getUsersApi({ size: 500, isActive: true })
      .then(({ data }) => {
        const payload = data?.data || data;
        const items   = payload?.content || payload || [];
        const out = {};
        for (const u of items) out[u.id] = u;
        setMap(out);
      })
      .catch(() => {});
  }, []);
  return map;
};

const userLabel = (u, id) => u
  ? (u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || `user#${id}`)
  : `user#${id}`;

// ── Create dialog ────────────────────────────────────────────────────
const NewDelegationDialog = ({ open, onClose, onCreated, mySelfId }) => {
  const [options, setOptions] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [input, setInput] = useState('');
  const [delegate, setDelegate] = useState(null);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [scope, setScope] = useState('ALL');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingUsers(true);
    getUsersApi({ search: input || undefined, size: 20, isActive: true })
      .then(({ data }) => {
        if (!active) return;
        const payload = data?.data || data;
        const items   = payload?.content || payload || [];
        setOptions((Array.isArray(items) ? items : []).filter((u) => u.id !== mySelfId));
      })
      .catch(() => { if (active) setOptions([]); })
      .finally(() => { if (active) setLoadingUsers(false); });
    return () => { active = false; };
  }, [open, input, mySelfId]);

  const reset = () => {
    setDelegate(null); setStartAt(''); setEndAt(''); setScope('ALL');
    setReason(''); setError(null);
  };

  const handleSave = () => {
    if (!delegate)        { setError('Pick a delegate.'); return; }
    if (!startAt || !endAt) { setError('Start and end are required.'); return; }
    if (endAt <= startAt) { setError('End must be after start.'); return; }
    setSaving(true); setError(null);
    createDelegationApi({
      delegateId: delegate.id,
      startAt,
      endAt,
      scope,
      reason: reason.trim() || null,
    })
      .then(() => { onCreated(); reset(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        Delegate my work
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Autocomplete
            value={delegate}
            options={options}
            loading={loadingUsers}
            onInputChange={(_e, v) => setInput(v)}
            onChange={(_e, v) => setDelegate(v)}
            getOptionLabel={(u) => u
              ? `${u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username} (${u.username})`
              : ''}
            isOptionEqualToValue={(a, b) => a?.id === b?.id}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Delegate to"
                placeholder="Type to search users"
                required
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingUsers ? <CircularProgress size={18} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />
          <Stack direction="row" spacing={2}>
            <TextField
              label="Start"
              type="datetime-local"
              value={startAt}
              InputLabelProps={{ shrink: true }}
              onChange={(e) => setStartAt(e.target.value)}
              fullWidth required
            />
            <TextField
              label="End"
              type="datetime-local"
              value={endAt}
              InputLabelProps={{ shrink: true }}
              onChange={(e) => setEndAt(e.target.value)}
              fullWidth required
            />
          </Stack>
          <TextField
            select label="Scope" value={scope}
            onChange={(e) => setScope(e.target.value)} fullWidth
          >
            {SCOPES.map((s) => (
              <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
            ))}
          </TextField>
          <TextField
            label="Reason (optional)" multiline minRows={2}
            value={reason} onChange={(e) => setReason(e.target.value)}
            fullWidth placeholder="e.g. Annual leave 15 Jan – 22 Jan"
          />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { reset(); onClose(); }}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={16} /> : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Table (shared between outgoing / incoming) ───────────────────────
const DelegationTable = ({ rows, userMap, onRevoke, showGrantor }) => {
  if (rows.length === 0) {
    return <Typography color="text.secondary">No delegations.</Typography>;
  }
  const fmt = (s) => s?.replace('T', ' ').slice(0, 16) || '—';
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>{showGrantor ? 'Grantor' : 'Delegate'}</TableCell>
          <TableCell>Scope</TableCell>
          <TableCell>Status</TableCell>
          <TableCell>Window</TableCell>
          <TableCell>Reason</TableCell>
          {!showGrantor && <TableCell align="right">Actions</TableCell>}
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((d) => {
          const peerId    = showGrantor ? d.grantorId : d.delegateId;
          const peer      = userMap[peerId];
          const revocable = d.status === 'SCHEDULED' || d.status === 'ACTIVE';
          return (
            <TableRow key={d.id} hover>
              <TableCell>{userLabel(peer, peerId)}</TableCell>
              <TableCell><Chip size="small" label={d.scope} variant="outlined" /></TableCell>
              <TableCell><Chip size="small" label={d.status} color={statusColor(d.status)} /></TableCell>
              <TableCell>{fmt(d.startAt)} → {fmt(d.endAt)}</TableCell>
              <TableCell>
                <Typography variant="body2" sx={{
                  maxWidth: 280, whiteSpace: 'nowrap',
                  overflow: 'hidden', textOverflow: 'ellipsis',
                }} title={d.reason || ''}>
                  {d.reason || '—'}
                </Typography>
              </TableCell>
              {!showGrantor && (
                <TableCell align="right">
                  {revocable && (
                    <Tooltip title="Revoke delegation">
                      <IconButton size="small" color="warning" onClick={() => onRevoke(d.id)}>
                        <RevokeIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};

// ── Main tab shell ───────────────────────────────────────────────────
const AdminDelegationsTab = () => {
  const { user } = useAuth();
  const userMap  = useUserMap();
  const [sub, setSub] = useState(0);
  const [outgoing, setOutgoing] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);
  const [newOpen, setNewOpen]   = useState(false);

  const reload = useCallback(() => {
    setLoading(true); setError(null);
    Promise.all([myOutgoingDelegationsApi(), myIncomingDelegationsApi()])
      .then(([out, inc]) => {
        setOutgoing(out.data?.data || out.data || []);
        setIncoming(inc.data?.data || inc.data || []);
      })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(reload, [reload]);

  const handleRevoke = (id) => {
    if (!window.confirm('Revoke this delegation? Active coverage stops immediately.')) return;
    revokeDelegationApi(id)
      .then(reload)
      .catch((e) => alert(e.response?.data?.message || e.message));
  };

  const activeOutgoing = useMemo(
    () => outgoing.filter((d) => d.status === 'ACTIVE' || d.status === 'SCHEDULED').length,
    [outgoing],
  );

  return (
    <Box sx={{ p: 3 }}>
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" fontWeight={700}>
              Out-of-Office delegations
            </Typography>
            <Typography variant="body2" color="text.secondary">
              During an active window, your approvals and/or tasks are re-routed to
              the delegate per the chosen scope.
            </Typography>
          </Box>
          <Tooltip title="Reload">
            <IconButton size="small" onClick={reload}><RefreshIcon fontSize="small" /></IconButton>
          </Tooltip>
          <Button variant="contained" startIcon={<AddIcon />}
                  onClick={() => setNewOpen(true)}>
            New delegation
          </Button>
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined">
        <Tabs value={sub} onChange={(_e, v) => setSub(v)}>
          <Tab label={`Outgoing (${activeOutgoing} active/scheduled)`} />
          <Tab label={`Incoming (${incoming.length})`} />
        </Tabs>
        <Box sx={{ p: 2 }}>
          {loading && <CircularProgress size={20} />}
          {!loading && sub === 0 && (
            <DelegationTable rows={outgoing} userMap={userMap}
                             onRevoke={handleRevoke} showGrantor={false} />
          )}
          {!loading && sub === 1 && (
            <DelegationTable rows={incoming} userMap={userMap}
                             onRevoke={handleRevoke} showGrantor />
          )}
        </Box>
      </Paper>

      <NewDelegationDialog
        open={newOpen} onClose={() => setNewOpen(false)}
        onCreated={reload} mySelfId={user?.id}
      />
    </Box>
  );
};

export default AdminDelegationsTab;
