import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, IconButton, MenuItem, Paper, Stack, Tab, Table, TableBody,
  TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon, Close as CloseIcon, PlayArrow as OpenIcon, Stop as CloseCycleIcon,
  Refresh as RefreshIcon, Visibility as ViewIcon, CheckCircle as ApproveIcon,
  Cancel as RevokeIcon, Edit as ModifyIcon,
} from '@mui/icons-material';
import {
  attestLineApi, closeCycleApi, createCycleApi, cycleLinesApi, cycleSummaryApi,
  listCyclesApi, myPendingLinesApi, openCycleApi,
} from '../../api/accessReviewApi';
import { getAllUsersApi } from '../../api/userApi';
import { useAuth } from '../../store/AuthContext';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7M — Access Review page.
 *
 * Three sub-tabs mirror the three user journeys:
 *   • Cycles     — admin landing. Create / open / close review cycles.
 *   • Cycle detail — summary tiles + line attestation table.
 *   • My queue   — reviewer-facing pending lines for the current user.
 */

const VERDICT_OPTIONS = [
  { value: 'APPROVED', label: 'Approve', color: 'success', icon: <ApproveIcon fontSize="small" /> },
  { value: 'REVOKE',   label: 'Revoke',  color: 'error',   icon: <RevokeIcon  fontSize="small" /> },
  { value: 'MODIFY',   label: 'Modify',  color: 'warning', icon: <ModifyIcon  fontSize="small" /> },
];

// ── Shared user label cache ──────────────────────────────────────────
// The backend returns user_id / role_id on lines; we fetch a page of
// users once and use the map for display without N+1 round-trips.
const useUserMap = () => {
  const [map, setMap] = useState({});
  useEffect(() => {
    getAllUsersApi({ isActive: true })
      .then((items) => {
        const out = {};
        for (const u of items) out[u.id] = u;
        setMap(out);
      })
      .catch(() => {});
  }, []);
  return map;
};

const personOf = (line, userMap) => {
  const u = userMap[line.userId];
  return line.userName || u?.fullName || u?.username || `user#${line.userId}`;
};

// ── Cycle create dialog ──────────────────────────────────────────────
const NewCycleDialog = ({ open, onClose, onCreated }) => {
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [scopeSiteIds, setScopeSiteIds] = useState('');
  const [scopeRoleIds, setScopeRoleIds] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  const reset = () => {
    setCode(''); setTitle(''); setDescription(''); setDueDate('');
    setScopeSiteIds(''); setScopeRoleIds(''); setError(null);
  };

  const handleSave = () => {
    if (!code || !title) {
      setError('Code and title are required.');
      return;
    }
    const body = { code: code.trim(), title: title.trim() };
    if (description) body.description = description;
    if (dueDate)     body.dueDate     = dueDate;
    // Both scope columns are JSON arrays of Long. Allow a comma list,
    // normalise to [1,2,3]. Empty = no filter (server treats as all).
    const parseIds = (csv) => {
      if (!csv.trim()) return null;
      const out = csv.split(',').map((s) => s.trim()).filter(Boolean).map(Number);
      if (out.some(Number.isNaN)) throw new Error('Scope must be comma-separated numeric ids.');
      return JSON.stringify(out);
    };
    try {
      const s = parseIds(scopeSiteIds); if (s) body.scopeSiteIdsJson = s;
      const r = parseIds(scopeRoleIds); if (r) body.scopeRoleIdsJson = r;
    } catch (e) {
      setError(e.message);
      return;
    }
    setSaving(true);
    setError(null);
    createCycleApi(body)
      .then(({ data }) => { onCreated(data?.data || data); reset(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        Create access-review cycle
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Code" value={code} onChange={(e) => setCode(e.target.value)}
                     fullWidth placeholder="Q4-2026-ACCESS" required />
          <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)}
                     fullWidth required />
          <TextField label="Description" value={description}
                     onChange={(e) => setDescription(e.target.value)}
                     fullWidth multiline minRows={2} />
          <TextField label="Due date" type="date" value={dueDate}
                     InputLabelProps={{ shrink: true }}
                     onChange={(e) => setDueDate(e.target.value)} fullWidth />
          <TextField label="Scope — site ids (CSV)"
                     value={scopeSiteIds}
                     onChange={(e) => setScopeSiteIds(e.target.value)}
                     fullWidth placeholder="e.g. 1,2 (empty = all sites)" />
          <TextField label="Scope — role ids (CSV)"
                     value={scopeRoleIds}
                     onChange={(e) => setScopeRoleIds(e.target.value)}
                     fullWidth placeholder="e.g. 3,7 (empty = all roles)" />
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

// ── Cycles list panel ────────────────────────────────────────────────
const CyclesPanel = ({ onInspect }) => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoad]    = useState(true);
  const [error, setError]     = useState(null);
  const [newOpen, setNewOpen] = useState(false);

  const reload = useCallback(() => {
    setLoad(true);
    listCyclesApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, []);
  useEffect(reload, [reload]);

  const handleOpen = (id) => openCycleApi(id).then(reload)
    .catch((e) => alert(e.response?.data?.message || e.message));
  const handleClose = (id) => closeCycleApi(id).then(reload)
    .catch((e) => alert(e.response?.data?.message || e.message));

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          Review cycles
        </Typography>
        <Tooltip title="Reload">
          <IconButton size="small" onClick={reload}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Button size="small" variant="contained" startIcon={<AddIcon />}
                onClick={() => setNewOpen(true)}>
          New cycle
        </Button>
      </Stack>
      {loading && <RowsSkeleton rows={4} />}
      {error   && <Alert severity="error">{error}</Alert>}
      {!loading && !error && rows.length === 0 && (
        <Typography color="text.secondary">No review cycles yet.</Typography>
      )}
      {!loading && rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Code</TableCell>
              <TableCell>Title</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Due</TableCell>
              <TableCell>Opened</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id} hover>
                <TableCell><strong>{c.code}</strong></TableCell>
                <TableCell>{c.title}</TableCell>
                <TableCell>
                  <Chip size="small" label={c.status}
                        color={c.status === 'OPEN' ? 'primary'
                              : c.status === 'CLOSED' ? 'default' : 'warning'} />
                </TableCell>
                <TableCell>{c.dueDate || '—'}</TableCell>
                <TableCell>{c.openedAt?.replace('T',' ').slice(0,16) || '—'}</TableCell>
                <TableCell align="right">
                  {c.status === 'DRAFT' && (
                    <Tooltip title="Open cycle & generate lines">
                      <IconButton size="small" onClick={() => handleOpen(c.id)}>
                        <OpenIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {c.status === 'OPEN' && (
                    <Tooltip title="Close cycle">
                      <IconButton size="small" onClick={() => handleClose(c.id)}>
                        <CloseCycleIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Inspect lines & summary">
                    <IconButton size="small" onClick={() => onInspect(c)}>
                      <ViewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <NewCycleDialog open={newOpen} onClose={() => setNewOpen(false)}
                      onCreated={() => reload()} />
    </Paper>
  );
};

// ── Line attest dialog ───────────────────────────────────────────────
const AttestDialog = ({ open, line, userMap, onClose, onDone }) => {
  const [verdict, setVerdict] = useState('APPROVED');
  const [comment, setComment] = useState('');
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState(null);

  useEffect(() => {
    if (open) {
      setVerdict('APPROVED');
      setComment('');
      setError(null);
    }
  }, [open]);

  const handleSave = () => {
    if (!comment.trim()) { setError('Comment is required.'); return; }
    setSaving(true);
    attestLineApi(line.id, verdict, comment.trim())
      .then(() => { onDone(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };

  if (!line) return null;
  const name = personOf(line, userMap);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        Attest line #{line.id}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            User: <strong>{name}</strong>
            {' · Role: '}<strong>{line.roleName || line.roleId}</strong>
          </Alert>
          <TextField select label="Verdict" value={verdict}
                     onChange={(e) => setVerdict(e.target.value)} fullWidth>
            {VERDICT_OPTIONS.map((o) => (
              <MenuItem key={o.value} value={o.value}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  {o.icon}<span>{o.label}</span>
                </Stack>
              </MenuItem>
            ))}
          </TextField>
          {verdict === 'REVOKE' && (
            <Alert severity="warning">
              {name} loses this role as soon as you submit. Other roles stay, and so does everything already signed.
            </Alert>
          )}
          {verdict === 'MODIFY' && (
            <Alert severity="info">Nothing changes by itself. An administrator makes the change under Users.</Alert>
          )}
          <TextField label="Comment (required)" value={comment}
                     onChange={(e) => setComment(e.target.value)}
                     fullWidth multiline minRows={3} required />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={16} /> : 'Submit attestation'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Cycle detail dialog ──────────────────────────────────────────────
const CycleDetailDialog = ({ cycle, open, onClose, userMap }) => {
  const { user: me } = useAuth();   // somebody else reviews your own access
  const [lines, setLines]   = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoad]  = useState(false);
  const [error, setError]   = useState(null);
  const [attestLine, setAttestLine] = useState(null);

  const reload = useCallback(() => {
    if (!cycle) return;
    setLoad(true);
    Promise.all([
      cycleLinesApi(cycle.id),
      cycleSummaryApi(cycle.id),
    ])
      .then(([linesRes, sumRes]) => {
        setLines(linesRes.data?.data || linesRes.data || []);
        setSummary(sumRes.data?.data || sumRes.data || {});
      })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, [cycle]);
  useEffect(() => { if (open) reload(); }, [open, reload]);

  if (!cycle) return null;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        {cycle.code} — {cycle.title}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading && <RowsSkeleton rows={4} />}
        {error   && <Alert severity="error">{error}</Alert>}
        {!loading && !error && (
          <>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
              <Chip label={`Total: ${summary.total || 0}`} />
              <Chip label={`Pending: ${summary.pending || 0}`} color="warning" variant="outlined" />
              <Chip label={`Approved: ${summary.approved || 0}`} color="success" variant="outlined" />
              <Chip label={`Revoke: ${summary.revoke || 0}`} color="error" variant="outlined" />
              <Chip label={`Modify: ${summary.modify || 0}`} variant="outlined" />
            </Stack>
            <Divider sx={{ mb: 2 }} />
            {lines.length === 0 && (
              <Typography color="text.secondary">
                No lines generated. Open the cycle to materialise one row per user × role.
              </Typography>
            )}
            {lines.length > 0 && (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>User</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Verdict</TableCell>
                    <TableCell>Reviewer</TableCell>
                    <TableCell>Reviewed at</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lines.map((l) => {
                    const reviewer = userMap[l.reviewerId];
                    return (
                      <TableRow key={l.id} hover>
                        <TableCell>{personOf(l, userMap)}</TableCell>
                        <TableCell>{l.roleName || l.roleId}</TableCell>
                        <TableCell>
                          <Chip size="small" label={l.verdict}
                                color={l.verdict === 'APPROVED' ? 'success'
                                     : l.verdict === 'REVOKE'   ? 'error'
                                     : l.verdict === 'MODIFY'   ? 'warning' : 'default'} />
                          {l.verdict === 'REVOKE' && l.roleHeld != null && (
                            <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                              {l.roleHeld ? 'has the role today' : 'role removed'}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>{reviewer ? (reviewer.fullName || reviewer.username) : (l.reviewerId ? `user#${l.reviewerId}` : '—')}</TableCell>
                        <TableCell>{l.reviewedAt?.replace('T',' ').slice(0,19) || '—'}</TableCell>
                        <TableCell align="right">
                          {cycle.status === 'OPEN' && l.verdict === 'PENDING' && l.userId !== me?.id && (
                            <Button size="small" variant="outlined"
                                    onClick={() => setAttestLine(l)}>
                              Attest
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </>
        )}
        <AttestDialog open={!!attestLine} line={attestLine} userMap={userMap}
                      onClose={() => setAttestLine(null)}
                      onDone={reload} />
      </DialogContent>
    </Dialog>
  );
};

// ── My queue panel (current reviewer's pending lines) ────────────────
const MyQueuePanel = ({ userMap }) => {
  const [rows, setRows]    = useState([]);
  const [loading, setLoad] = useState(true);
  const [error, setError]  = useState(null);
  const [attestLine, setAttest] = useState(null);

  const reload = useCallback(() => {
    setLoad(true);
    myPendingLinesApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, []);
  useEffect(reload, [reload]);

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          My pending attestations
        </Typography>
        <Tooltip title="Reload">
          <IconButton size="small" onClick={reload}><RefreshIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>
      {loading && <RowsSkeleton rows={4} />}
      {error   && <Alert severity="error">{error}</Alert>}
      {!loading && !error && rows.length === 0 && (
        <Typography color="text.secondary">No lines waiting for your attestation.</Typography>
      )}
      {!loading && rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Cycle</TableCell>
              <TableCell>User</TableCell>
              <TableCell>Role</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((l) => (
              <TableRow key={l.id} hover>
                <TableCell>{l.cycleCode || `#${l.cycleId}`}</TableCell>
                <TableCell>{personOf(l, userMap)}</TableCell>
                <TableCell>{l.roleName || l.roleId}</TableCell>
                <TableCell align="right">
                  <Button size="small" variant="outlined" onClick={() => setAttest(l)}>
                    Attest
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <AttestDialog open={!!attestLine} line={attestLine} userMap={userMap}
                    onClose={() => setAttest(null)} onDone={reload} />
    </Paper>
  );
};

// ── Main tab shell ───────────────────────────────────────────────────
const AdminAccessReviewTab = () => {
  const [sub, setSub] = useState(0);
  const [inspect, setInspect] = useState(null);
  const userMap = useUserMap();

  return (
    <Box sx={{ p: 3 }}>
      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Tabs value={sub} onChange={(_e, v) => setSub(v)}>
          <Tab label="Cycles" />
          <Tab label="My queue" />
        </Tabs>
      </Paper>

      {sub === 0 && (
        <CyclesPanel onInspect={setInspect} />
      )}
      {sub === 1 && (
        <MyQueuePanel userMap={userMap} />
      )}

      <CycleDetailDialog open={!!inspect} cycle={inspect}
                          onClose={() => setInspect(null)}
                          userMap={userMap} />
    </Box>
  );
};

export default AdminAccessReviewTab;

// expose for tests / future navigation
export { useUserMap };
