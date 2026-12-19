import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon, Close as CloseIcon, Download as DownloadIcon,
  Cancel as RejectIcon, Refresh as RefreshIcon,
} from '@mui/icons-material';
import {
  createDsarApi, fulfillDsarAccessApi, listDsarApi, rejectDsarApi, triageDsarApi,
} from '../../api/complianceApi';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7O — GDPR DSAR queue.
 *
 * Shows Data Subject Access Requests, each walking:
 *   PENDING → OPEN → IN_PROGRESS → COMPLETED (or REJECTED).
 *
 * For ACCESS requests, "Fulfill" downloads the ZIP returned by the
 * backend and marks the request COMPLETED server-side.
 */

const REQUEST_TYPES = ['ACCESS', 'DELETE', 'RECTIFY'];
const STATUSES      = ['PENDING', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'];

const statusColor = (s) => ({
  PENDING:    'default',
  OPEN:       'info',
  IN_PROGRESS:'warning',
  COMPLETED:  'success',
  REJECTED:   'error',
}[s] || 'default');

// ── New DSAR dialog ──────────────────────────────────────────────────
const NewDsarDialog = ({ open, onClose, onCreated }) => {
  const [subjectUserId, setSubjectUserId] = useState('');
  const [subjectName,   setSubjectName]   = useState('');
  const [subjectEmail,  setSubjectEmail]  = useState('');
  const [requestType,   setRequestType]   = useState('ACCESS');
  const [requestNotes,  setRequestNotes]  = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  const reset = () => {
    setSubjectUserId(''); setSubjectName(''); setSubjectEmail('');
    setRequestType('ACCESS'); setRequestNotes(''); setError(null);
  };

  const handleSave = () => {
    if (!subjectName && !subjectEmail && !subjectUserId) {
      setError('Provide at least one subject identifier (user id, name, or email).');
      return;
    }
    setSaving(true); setError(null);
    createDsarApi({
      subjectUserId: subjectUserId ? Number(subjectUserId) : null,
      subjectName:   subjectName.trim() || null,
      subjectEmail:  subjectEmail.trim() || null,
      requestType,
      requestNotes:  requestNotes.trim() || null,
    })
      .then(() => { onCreated(); reset(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        File a new DSAR
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Subject user id (optional)" type="number"
                     value={subjectUserId}
                     onChange={(e) => setSubjectUserId(e.target.value)}
                     fullWidth helperText="If the subject is an existing user, link by id" />
          <Stack direction="row" spacing={2}>
            <TextField label="Subject name" value={subjectName}
                       onChange={(e) => setSubjectName(e.target.value)}
                       fullWidth />
            <TextField label="Subject email" type="email" value={subjectEmail}
                       onChange={(e) => setSubjectEmail(e.target.value)}
                       fullWidth />
          </Stack>
          <TextField select label="Request type" value={requestType}
                     onChange={(e) => setRequestType(e.target.value)} fullWidth>
            {REQUEST_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
          </TextField>
          <TextField label="Request notes" multiline minRows={3}
                     value={requestNotes}
                     onChange={(e) => setRequestNotes(e.target.value)}
                     fullWidth />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { reset(); onClose(); }}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={16} /> : 'File DSAR'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Triage dialog ────────────────────────────────────────────────────
const TriageDialog = ({ row, open, onClose, onDone }) => {
  const [assigneeId, setAssigneeId] = useState('');
  const [nextStatus, setNextStatus] = useState('OPEN');
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  useEffect(() => {
    if (!open || !row) return;
    setAssigneeId(row.assignedToId || '');
    setNextStatus(row.status === 'PENDING' ? 'OPEN' : (row.status || 'OPEN'));
    setError(null);
  }, [open, row]);

  const handleSave = () => {
    setSaving(true); setError(null);
    triageDsarApi(row.id, {
      assigneeId: assigneeId ? Number(assigneeId) : null,
      nextStatus,
    })
      .then(() => { onDone(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };
  if (!row) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        Triage DSAR #{row.id}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Assignee user id" type="number"
                     value={assigneeId}
                     onChange={(e) => setAssigneeId(e.target.value)}
                     fullWidth />
          <TextField select label="Next status" value={nextStatus}
                     onChange={(e) => setNextStatus(e.target.value)} fullWidth>
            {['OPEN','IN_PROGRESS','COMPLETED'].map((s) =>
              <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={16} /> : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Reject dialog ────────────────────────────────────────────────────
const RejectDialog = ({ row, open, onClose, onDone }) => {
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);
  useEffect(() => { if (open) { setNotes(''); setError(null); } }, [open]);
  const handleSave = () => {
    if (!notes.trim()) { setError('Decision notes are required.'); return; }
    setSaving(true); setError(null);
    rejectDsarApi(row.id, notes.trim())
      .then(() => { onDone(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };
  if (!row) return null;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        Reject DSAR #{row.id}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <TextField label="Decision notes (required)" value={notes}
                   onChange={(e) => setNotes(e.target.value)}
                   fullWidth multiline minRows={3}
                   placeholder="State the lawful basis for rejection." />
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="error" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={16} /> : 'Reject'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Tab body ─────────────────────────────────────────────────────────
const AdminDsarTab = () => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [triage, setTriage]   = useState(null);
  const [reject, setReject]   = useState(null);
  const [downloading, setDownloading] = useState(null);

  const reload = useCallback(() => {
    setLoading(true); setError(null);
    listDsarApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(reload, [reload]);

  const handleFulfill = (row) => {
    setDownloading(row.id);
    fulfillDsarAccessApi(row.id)
      .then(({ data }) => {
        // Trigger browser download without leaking URL to console/history.
        const blob = new Blob([data], { type: 'application/zip' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url;
        a.download = `dsar-${row.id}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        reload();
      })
      .catch((e) => alert(e.response?.data?.message || e.message))
      .finally(() => setDownloading(null));
  };

  return (
    <Box sx={{ p: 3 }}>
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" fontWeight={700}>
              Data Subject Access Requests (GDPR Art. 15 / 16 / 17)
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Log the request, triage to a handler, fulfill ACCESS with an exported ZIP
              or record a reasoned rejection.
            </Typography>
          </Box>
          <Tooltip title="Reload"><IconButton size="small" onClick={reload}>
            <RefreshIcon fontSize="small" /></IconButton></Tooltip>
          <Button variant="contained" startIcon={<AddIcon />}
                  onClick={() => setNewOpen(true)}>
            File DSAR
          </Button>
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        {loading && <RowsSkeleton rows={4} />}
        {!loading && rows.length === 0 && (
          <Typography color="text.secondary">No DSAR requests on file.</Typography>
        )}
        {!loading && rows.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Subject</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Assignee</TableCell>
                <TableCell>Fulfilled</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((d) => {
                const terminal = d.status === 'COMPLETED' || d.status === 'REJECTED';
                return (
                  <TableRow key={d.id} hover>
                    <TableCell>#{d.id}</TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        <strong>{d.subjectName || '—'}</strong>
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {d.subjectEmail || (d.subjectUserId ? `user#${d.subjectUserId}` : '—')}
                      </Typography>
                    </TableCell>
                    <TableCell><Chip size="small" label={d.requestType} variant="outlined" /></TableCell>
                    <TableCell>
                      <Chip size="small" label={d.status} color={statusColor(d.status)} />
                    </TableCell>
                    <TableCell>{d.assignedToId ? `user#${d.assignedToId}` : '—'}</TableCell>
                    <TableCell>{d.fulfilledAt?.replace('T',' ').slice(0,16) || '—'}</TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                        {!terminal && (
                          <Tooltip title="Triage / assign">
                            <IconButton size="small" onClick={() => setTriage(d)}>
                              <AddIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {!terminal && d.requestType === 'ACCESS' && (
                          <Tooltip title="Build subject-access ZIP & mark completed">
                            <span>
                              <IconButton size="small" color="primary"
                                          disabled={downloading === d.id}
                                          onClick={() => handleFulfill(d)}>
                                {downloading === d.id
                                  ? <CircularProgress size={16} />
                                  : <DownloadIcon fontSize="small" />}
                              </IconButton>
                            </span>
                          </Tooltip>
                        )}
                        {!terminal && (
                          <Tooltip title="Reject with notes">
                            <IconButton size="small" color="error"
                                        onClick={() => setReject(d)}>
                              <RejectIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Paper>

      <NewDsarDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={reload} />
      <TriageDialog  open={!!triage} row={triage} onClose={() => setTriage(null)} onDone={reload} />
      <RejectDialog  open={!!reject} row={reject} onClose={() => setReject(null)} onDone={reload} />
    </Box>
  );
};

export default AdminDsarTab;
export { STATUSES };
