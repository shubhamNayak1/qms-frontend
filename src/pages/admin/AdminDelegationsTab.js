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
  createDelegationApi, delegationPeopleApi, myIncomingDelegationsApi, myOutgoingDelegationsApi,
  revokeDelegationApi,
} from '../../api/delegationApi';
import { useAuth } from '../../store/AuthContext';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7N — Delegation (Out-of-Office) UI.
 *
 * Self-service page, for every user from the menu under the picture: each manages their own outgoing delegations
 * and sees incoming ones (work they've been asked to cover).
 *
 * Status is server-managed:
 *   SCHEDULED → ACTIVE (at startAt) → EXPIRED (at endAt)
 *   any state → REVOKED via the explicit action.
 *
 * It covers document work only (see DmsPeople on the server).
 */

const SCOPES = [
  { value: 'ALL',       label: 'All my document work' },
  { value: 'APPROVALS', label: 'Reviews and approvals only' },
];

const statusColor = (s) => ({
  SCHEDULED: 'info',
  ACTIVE:    'success',
  EXPIRED:   'default',
  REVOKED:   'warning',
}[s] || 'default');

// Everyone who can be chosen, and the names behind the ids.
const usePeople = () => {
  const [people, setPeople] = useState([]);
  useEffect(() => {
    delegationPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {});
  }, []);
  return people;
};

const userLabel = (u, id) => u
  ? (u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || `user#${id}`)
  : `user#${id}`;

// ── Create dialog ────────────────────────────────────────────────────
const NewDelegationDialog = ({ open, onClose, onCreated, people }) => {
  const [delegate, setDelegate] = useState(null);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [scope, setScope] = useState('ALL');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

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
            options={people}
            onChange={(_e, v) => setDelegate(v)}
            getOptionLabel={(u) => u
              ? `${u.fullName || u.username} (${u.username})${u.department ? ` · ${u.department}` : ''}`
              : ''}
            isOptionEqualToValue={(a, b) => a?.id === b?.id}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Delegate to"
                placeholder="Type to search users"
                required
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
  const people   = usePeople();
  const userMap  = useMemo(() => Object.fromEntries(people.map((u) => [u.id, u])), [people]);
  const others   = useMemo(() => people.filter((u) => u.id !== user?.id), [people, user?.id]);
  const [sub, setSub] = useState(0);
  const [outgoing, setOutgoing] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [loading, setLoading]   = useState(true);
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
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Box sx={{ flex: '1 1 260px' }}>
            <Typography variant="h6" fontWeight={700}>
              Out-of-Office delegations
            </Typography>
            <Typography variant="body2" color="text.secondary">
              While you are away, the person you choose can review and approve documents
              for you. If you head a department, they can also do your steps on its quality
              records. They need the permission for a step themselves and sign with their own name.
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
        <Tabs value={sub} onChange={(_e, v) => setSub(v)} variant="scrollable" allowScrollButtonsMobile>
          <Tab label={`Outgoing (${activeOutgoing})`} />
          <Tab label={`Incoming (${incoming.length})`} />
        </Tabs>
        <Box sx={{ p: 2 }}>
          {loading && <RowsSkeleton rows={4} />}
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
        onCreated={reload} people={others}
      />
    </Box>
  );
};

export default AdminDelegationsTab;
