import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Stack, Switch, Tab, Table,
  TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  Add as AddIcon, Close as CloseIcon, Edit as EditIcon, PlayArrow as RunIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import {
  listRetentionPoliciesApi, retentionLogApi, runRetentionSweepApi,
  saveRetentionPolicyApi,
} from '../../api/complianceApi';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7O — Retention Policy UI.
 *
 * Two panels: policies and recent action log. SUPER_ADMIN owns the
 * save and run-now buttons; QA_MANAGER has read.
 */

const RECORD_TYPES = ['CAPA', 'DEVIATION', 'CHANGE_CONTROL', 'INCIDENT', 'MARKET_COMPLAINT', 'AUDIT_EVENT'];
// Nothing is ever deleted: the strongest retention action is Archive (record kept, read-only).
const ACTIONS      = ['NOOP', 'ARCHIVE'];

const actionColor = (a) => ({ NOOP: 'default', ARCHIVE: 'warning', PURGE: 'error' }[a] || 'default');

const PolicyDialog = ({ open, onClose, initial, onSaved }) => {
  const [recordType, setRecordType]       = useState('');
  const [retentionDays, setRetentionDays] = useState(2555); // ~7 years
  const [action, setAction]               = useState('ARCHIVE');
  const [legalHold, setLegalHold]         = useState(false);
  const [notes, setNotes]                 = useState('');
  const [saving, setSaving]               = useState(false);
  const [error, setError]                 = useState(null);

  useEffect(() => {
    if (!open) return;
    setRecordType(initial?.recordType || '');
    setRetentionDays(initial?.retentionDays ?? 2555);
    setAction(initial?.action || 'ARCHIVE');
    setLegalHold(!!initial?.legalHold);
    setNotes(initial?.notes || '');
    setError(null);
  }, [open, initial]);

  const handleSave = () => {
    if (!recordType) { setError('Record type is required.'); return; }
    if (!retentionDays || retentionDays < 1) { setError('Retention days must be > 0.'); return; }
    setSaving(true); setError(null);
    saveRetentionPolicyApi({
      ...(initial?.id ? { id: initial.id } : {}),
      recordType,
      retentionDays: Number(retentionDays),
      action,
      legalHold,
      notes: notes.trim() || null,
    })
      .then(() => { onSaved(); onClose(); })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {initial?.id ? `Edit policy #${initial.id}` : 'New retention policy'}
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select label="Record type" value={recordType}
                     onChange={(e) => setRecordType(e.target.value)}
                     fullWidth required disabled={!!initial?.id}>
            {RECORD_TYPES.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
          <TextField label="Retention days" type="number"
                     value={retentionDays}
                     onChange={(e) => setRetentionDays(e.target.value)}
                     helperText="How long to keep after record's terminal date (e.g. 2555 ≈ 7 years)"
                     fullWidth required />
          <TextField select label="Action at expiry" value={action}
                     onChange={(e) => setAction(e.target.value)} fullWidth
                     helperText="Archive keeps the record and marks it archived. Records are never deleted.">
            {ACTIONS.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
          </TextField>
          <FormControlLabel
            control={<Switch checked={legalHold}
                             onChange={(e) => setLegalHold(e.target.checked)} />}
            label="Legal hold — ignore retention sweep until released"
          />
          <TextField label="Notes (optional)" multiline minRows={2}
                     value={notes} onChange={(e) => setNotes(e.target.value)}
                     fullWidth />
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

const PoliciesPanel = () => {
  const [rows, setRows]   = useState([]);
  const [loading, setLoad]= useState(true);
  const [error, setError] = useState(null);
  const [dlgOpen, setDlg] = useState(false);
  const [editRow, setEdit] = useState(null);
  const [sweeping, setSweep] = useState(false);
  const [sweepResult, setSweepRes] = useState(null);

  const reload = useCallback(() => {
    setLoad(true);
    listRetentionPoliciesApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, []);
  useEffect(reload, [reload]);

  const handleRunNow = () => {
    if (!window.confirm('Run the retention sweep now? Closed records past their retention period will be archived (kept, not deleted).')) return;
    setSweep(true); setSweepRes(null);
    runRetentionSweepApi()
      .then(({ data }) => setSweepRes(data?.data || data || {}))
      .catch((e) => alert(e.response?.data?.message || e.message))
      .finally(() => setSweep(false));
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          Retention policies
        </Typography>
        <Tooltip title="Reload">
          <IconButton size="small" onClick={reload}><RefreshIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Button size="small" variant="outlined" startIcon={<RunIcon />}
                onClick={handleRunNow} disabled={sweeping}>
          {sweeping ? 'Sweeping…' : 'Run sweep now'}
        </Button>
        <Button size="small" variant="contained" startIcon={<AddIcon />}
                onClick={() => { setEdit(null); setDlg(true); }}>
          New policy
        </Button>
      </Stack>

      {sweepResult && (
        <Alert severity="success" sx={{ mb: 1 }}>
          Sweep complete: {Object.entries(sweepResult).map(([k, v]) => `${k}=${v}`).join(' · ')}
        </Alert>
      )}
      {loading && <RowsSkeleton rows={4} />}
      {error   && <Alert severity="error">{error}</Alert>}
      {!loading && rows.length === 0 && (
        <Typography color="text.secondary">No retention policies defined yet.</Typography>
      )}
      {!loading && rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Record type</TableCell>
              <TableCell>Retention</TableCell>
              <TableCell>Action</TableCell>
              <TableCell>Legal hold</TableCell>
              <TableCell>Notes</TableCell>
              <TableCell align="right">Edit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell><strong>{p.recordType}</strong></TableCell>
                <TableCell>{p.retentionDays} days (~{Math.round(p.retentionDays/365)} y)</TableCell>
                <TableCell>
                  <Chip size="small" label={p.action} color={actionColor(p.action)} />
                </TableCell>
                <TableCell>
                  {p.legalHold
                    ? <Chip size="small" color="warning" label="HELD" />
                    : <Typography variant="caption" color="text.secondary">—</Typography>}
                </TableCell>
                <TableCell sx={{ maxWidth: 220 }}>
                  <Typography variant="body2" noWrap title={p.notes || ''}>
                    {p.notes || '—'}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <IconButton size="small"
                              onClick={() => { setEdit(p); setDlg(true); }}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <PolicyDialog open={dlgOpen} onClose={() => setDlg(false)}
                    initial={editRow} onSaved={reload} />
    </Paper>
  );
};

const RetentionLogPanel = () => {
  const [rows, setRows]    = useState([]);
  const [loading, setLoad] = useState(true);
  const [error, setError]  = useState(null);
  const reload = useCallback(() => {
    setLoad(true);
    retentionLogApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, []);
  useEffect(reload, [reload]);
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          Recent actions
        </Typography>
        <Tooltip title="Reload">
          <IconButton size="small" onClick={reload}><RefreshIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>
      {loading && <RowsSkeleton rows={4} />}
      {error   && <Alert severity="error">{error}</Alert>}
      {!loading && rows.length === 0 && (
        <Typography color="text.secondary">No retention actions recorded yet.</Typography>
      )}
      {!loading && rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>When</TableCell>
              <TableCell>Record type</TableCell>
              <TableCell>Record</TableCell>
              <TableCell>Action</TableCell>
              <TableCell>Policy</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell>{r.executedAt?.replace('T',' ').slice(0,19) || '—'}</TableCell>
                <TableCell>{r.recordType}</TableCell>
                <TableCell>{r.recordNumber || `#${r.recordId}`}</TableCell>
                <TableCell>
                  <Chip size="small" label={r.action} color={actionColor(r.action)} />
                </TableCell>
                <TableCell>#{r.policyId || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
};

const AdminRetentionTab = () => {
  const [sub, setSub] = useState(0);
  return (
    <Box sx={{ p: 3 }}>
      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Tabs value={sub} onChange={(_e, v) => setSub(v)}>
          <Tab label="Policies" />
          <Tab label="Action log" />
        </Tabs>
      </Paper>
      {sub === 0 && <PoliciesPanel />}
      {sub === 1 && <RetentionLogPanel />}
    </Box>
  );
};

export default AdminRetentionTab;
