import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogContent,
  DialogTitle, Divider, IconButton, MenuItem, Paper, Stack, Step, StepLabel,
  Stepper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip,
  Typography,
} from '@mui/material';
import {
  Close as CloseIcon, OpenInNew as OpenInNewIcon, Refresh as RefreshIcon,
} from '@mui/icons-material';
import { getUsersApi } from '../../api/userApi';
import {
  executeTransferApi, listRecentTransfersApi, listTransferLinesApi,
  previewTransferApi,
} from '../../api/recordTransferApi';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7L — Transfer-Records wizard.
 *
 * Reassigns a user's in-flight QMS records to another user. Walks the
 * admin through From → To → Scope → Preview → Confirm, then shows the
 * aggregate result and offers to drill into the per-record lines from
 * Stage 7J.
 *
 * SUPER_ADMIN only on the execute path (enforced server-side; the tab
 * is also gated by permission in AdminPage.js).
 */
const SCOPES = [
  { key: 'ALL',              label: 'All modules' },
  { key: 'CAPA',             label: 'CAPA only' },
  { key: 'DEVIATION',        label: 'Deviation only' },
  { key: 'CHANGE_CONTROL',   label: 'Change Control only' },
  { key: 'INCIDENT',         label: 'Incident only' },
  { key: 'MARKET_COMPLAINT', label: 'Market Complaint only' },
];

const STEPS = ['From user', 'To user', 'Scope', 'Preview & reason'];

// ── Shared user picker (used in both "from" and "to" steps) ──────────
const UserPicker = ({ label, value, onChange }) => {
  const [options, setOptions]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [input, setInput]       = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getUsersApi({ search: input || undefined, size: 20, isActive: true })
      .then(({ data }) => {
        if (!active) return;
        const payload = data?.data || data;
        const items   = payload?.content || payload || [];
        setOptions(Array.isArray(items) ? items : []);
      })
      .catch(() => { if (active) setOptions([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [input]);

  return (
    <Autocomplete
      fullWidth
      value={value}
      options={options}
      loading={loading}
      onInputChange={(_e, v) => setInput(v)}
      onChange={(_e, v)      => onChange(v)}
      getOptionLabel={(u) => u
        ? `${u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username}  (${u.username})`
        : ''
      }
      isOptionEqualToValue={(a, b) => a?.id === b?.id}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder="Type to search users"
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {loading ? <CircularProgress size={18} /> : null}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
};

// ── Lines drill-down dialog (per-record audit, Stage 7J) ─────────────
const LinesDialog = ({ transferId, open, onClose }) => {
  const [lines, setLines]   = useState([]);
  const [loading, setLoad]  = useState(false);
  const [error, setError]   = useState(null);
  useEffect(() => {
    if (!open || !transferId) return;
    setLoad(true);
    listTransferLinesApi(transferId)
      .then(({ data }) => setLines(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, [open, transferId]);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        Transfer #{transferId} — per-record audit
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading && <RowsSkeleton rows={4} />}
        {error   && <Alert severity="error">{error}</Alert>}
        {!loading && !error && lines.length === 0 && (
          <Typography color="text.secondary">No records touched by this transfer.</Typography>
        )}
        {!loading && lines.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Type</TableCell>
                <TableCell>Record #</TableCell>
                <TableCell>Prev assignee</TableCell>
                <TableCell>New assignee</TableCell>
                <TableCell>Status at move</TableCell>
                <TableCell>Moved at</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lines.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell><Chip size="small" label={l.recordType} /></TableCell>
                  <TableCell>{l.recordNumber || `#${l.recordId}`}</TableCell>
                  <TableCell>{l.previousAssigneeName || '—'}</TableCell>
                  <TableCell>{l.newAssigneeName || `user#${l.newAssigneeId}`}</TableCell>
                  <TableCell>{l.previousStatus || '—'}</TableCell>
                  <TableCell>{l.movedAt?.replace('T', ' ').slice(0, 19) || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
};

// ── Recent transfers panel ───────────────────────────────────────────
const RecentTransfersPanel = ({ onInspect, refreshKey }) => {
  const [rows, setRows]     = useState([]);
  const [loading, setLoad]  = useState(true);
  const [error, setError]   = useState(null);
  const reload = useCallback(() => {
    setLoad(true);
    listRecentTransfersApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, []);
  useEffect(reload, [reload, refreshKey]);
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          Recent transfers
        </Typography>
        <Tooltip title="Reload">
          <IconButton size="small" onClick={reload}><RefreshIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>
      {loading && <RowsSkeleton rows={4} />}
      {error   && <Alert severity="error">{error}</Alert>}
      {!loading && !error && rows.length === 0 && (
        <Typography color="text.secondary">No transfers recorded yet.</Typography>
      )}
      {!loading && rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>From → To</TableCell>
              <TableCell>Scope</TableCell>
              <TableCell>Moved</TableCell>
              <TableCell>By / When</TableCell>
              <TableCell align="right">Lines</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => {
              const moved = (r.movedCapa||0)+(r.movedDeviation||0)+(r.movedChangeControl||0)
                           +(r.movedIncident||0)+(r.movedMarketComplaint||0);
              return (
                <TableRow key={r.id} hover>
                  <TableCell>#{r.id}</TableCell>
                  <TableCell>user#{r.fromUserId} → user#{r.toUserId}</TableCell>
                  <TableCell><Chip size="small" label={r.scope} /></TableCell>
                  <TableCell>
                    <Tooltip title={`CAPA ${r.movedCapa||0} · DEV ${r.movedDeviation||0} · CC ${r.movedChangeControl||0} · INC ${r.movedIncident||0} · MC ${r.movedMarketComplaint||0}`}>
                      <span>{moved}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    {r.executedBy || '—'}<br/>
                    <Typography variant="caption" color="text.secondary">
                      {r.executedAt?.replace('T',' ').slice(0,19) || '—'}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="View per-record lines">
                      <IconButton size="small" onClick={() => onInspect(r.id)}>
                        <OpenInNewIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
};

// ── Main wizard ──────────────────────────────────────────────────────
const AdminTransferRecordsTab = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [fromUser,   setFromUser]   = useState(null);
  const [toUser,     setToUser]     = useState(null);
  const [scope,      setScope]      = useState('ALL');
  const [reason,     setReason]     = useState('');
  const [preview,    setPreview]    = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [executing,  setExecuting]  = useState(false);
  const [error,      setError]      = useState(null);
  const [result,     setResult]     = useState(null);
  const [inspectId,  setInspectId]  = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Refresh preview whenever From / Scope changes and we're on the preview step.
  useEffect(() => {
    if (activeStep !== 3 || !fromUser) return;
    setPreviewing(true);
    setError(null);
    previewTransferApi(fromUser.id, scope)
      .then(({ data }) => setPreview(data?.data || data || {}))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setPreviewing(false));
  }, [activeStep, fromUser, scope]);

  const previewTotal = useMemo(
    () => Object.values(preview || {}).reduce((s, n) => s + (Number(n) || 0), 0),
    [preview],
  );

  const sameUser = fromUser && toUser && fromUser.id === toUser.id;

  const canNext = useMemo(() => {
    if (activeStep === 0) return !!fromUser;
    if (activeStep === 1) return !!toUser && !sameUser;
    if (activeStep === 2) return !!scope;
    if (activeStep === 3) return reason.trim().length > 0 && previewTotal > 0 && !executing;
    return false;
  }, [activeStep, fromUser, toUser, scope, reason, previewTotal, executing, sameUser]);

  const handleNext = () => setActiveStep((s) => s + 1);
  const handleBack = () => setActiveStep((s) => Math.max(0, s - 1));

  const handleExecute = () => {
    setExecuting(true);
    setError(null);
    executeTransferApi({
      fromUserId: fromUser.id,
      toUserId:   toUser.id,
      scope,
      reason:     reason.trim(),
    })
      .then(({ data }) => {
        setResult(data?.data || data);
        setRefreshKey((k) => k + 1);
      })
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setExecuting(false));
  };

  const handleReset = () => {
    setActiveStep(0);
    setFromUser(null);
    setToUser(null);
    setScope('ALL');
    setReason('');
    setPreview(null);
    setResult(null);
    setError(null);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={3}>
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="h6" fontWeight={700} gutterBottom>
            Transfer in-flight records
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Moves a person's open CAPA, deviation, change control, incident and
            complaint records to somebody else: the records assigned to them, and
            those they raised that nobody else is assigned to. The new person does
            the remaining steps of the raiser. Who raised a record stays visible,
            and each move is in the audit trail of the record.
          </Typography>

          <Stepper activeStep={activeStep} sx={{ mb: 3 }}>
            {STEPS.map((label) => (
              <Step key={label}><StepLabel>{label}</StepLabel></Step>
            ))}
          </Stepper>

          {/* ── Step 0: From user ─────────────────────────────── */}
          {activeStep === 0 && (
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Pick the user whose records should be moved.
              </Typography>
              <UserPicker label="From user" value={fromUser} onChange={setFromUser} />
            </Stack>
          )}

          {/* ── Step 1: To user ───────────────────────────────── */}
          {activeStep === 1 && (
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Pick the user who will receive the records.
                Must be active and different from the From user.
              </Typography>
              <UserPicker label="To user" value={toUser} onChange={setToUser} />
              {sameUser && (
                <Alert severity="warning">From and To must be different users.</Alert>
              )}
            </Stack>
          )}

          {/* ── Step 2: Scope ─────────────────────────────────── */}
          {activeStep === 2 && (
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Restrict the transfer to one module, or move everything.
              </Typography>
              <TextField
                select
                label="Scope"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                fullWidth
              >
                {SCOPES.map((s) => (
                  <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>
                ))}
              </TextField>
            </Stack>
          )}

          {/* ── Step 3: Preview + reason + execute ────────────── */}
          {activeStep === 3 && (
            <Stack spacing={2}>
              <Alert severity="info">
                <strong>{fromUser?.username}</strong> → <strong>{toUser?.username}</strong>
                {' · scope '}<strong>{scope}</strong>
              </Alert>

              <Box>
                <Typography variant="subtitle2" gutterBottom>Preview counts</Typography>
                {previewing && <CircularProgress size={18} />}
                {!previewing && preview && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {Object.entries(preview).map(([k, n]) => (
                      <Chip key={k} label={`${k}: ${n}`} variant="outlined" />
                    ))}
                    <Chip color="primary" label={`Total: ${previewTotal}`} />
                  </Stack>
                )}
                {!previewing && previewTotal === 0 && (
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    This person has no open records here. Nothing to move.
                  </Alert>
                )}
              </Box>

              <TextField
                label="Reason (required)"
                multiline minRows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. user has left the organisation; assignee re-pointed to replacement QA"
                fullWidth
              />

              {error && <Alert severity="error">{error}</Alert>}

              {result && (
                <Alert severity="success">
                  Transfer #{result.id} executed —
                  {' '}CAPA {result.movedCapa || 0} · DEV {result.movedDeviation || 0}
                  {' '}· CC {result.movedChangeControl || 0} · INC {result.movedIncident || 0}
                  {' '}· MC {result.movedMarketComplaint || 0}.
                  <Button
                    size="small" sx={{ ml: 2 }}
                    onClick={() => setInspectId(result.id)}
                  >
                    View lines
                  </Button>
                </Alert>
              )}
            </Stack>
          )}

          <Divider sx={{ my: 3 }} />

          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {result && (
              <Button onClick={handleReset}>Start another</Button>
            )}
            {activeStep > 0 && !result && (
              <Button onClick={handleBack} disabled={executing}>Back</Button>
            )}
            {activeStep < 3 && (
              <Button variant="contained" onClick={handleNext} disabled={!canNext}>
                Next
              </Button>
            )}
            {activeStep === 3 && !result && (
              <Button
                variant="contained" color="primary"
                onClick={handleExecute}
                disabled={!canNext}
              >
                {executing ? <CircularProgress size={16} /> : `Execute (move ${previewTotal})`}
              </Button>
            )}
          </Stack>
        </Paper>

        <RecentTransfersPanel onInspect={setInspectId} refreshKey={refreshKey} />
      </Stack>

      <LinesDialog
        transferId={inspectId}
        open={!!inspectId}
        onClose={() => setInspectId(null)}
      />
    </Box>
  );
};

export default AdminTransferRecordsTab;
