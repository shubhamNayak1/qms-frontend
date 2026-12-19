import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Divider,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  AddCircleOutline as AddIcon,
  PlayArrow as ActivateIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  CheckCircle as ActiveIcon,
  HourglassBottom as DraftIcon,
} from '@mui/icons-material';
import {
  listWorkflowsApi, listTransitionsApi, createWorkflowDraftApi,
  activateWorkflowApi, saveTransitionApi, disableTransitionApi, enableTransitionApi,
} from '../../api/workflowDesignerApi';
import useESignGuard from '../../hooks/useESignGuard';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 9D — Admin workflow designer surface.
 *
 * SUPER_ADMIN only on the server. The UI itself guards nothing — if
 * a non-SUPER_ADMIN reaches this tab, the server returns 403 and the
 * errors render inline.
 *
 * Flow:
 *   • Pick a record type (CAPA / DEVIATION / …). A dropdown lists
 *     every draft and active version for that type with a chip.
 *   • Select a version → the transitions table loads below.
 *   • "New draft" on a record type auto-versions server-side.
 *   • "Activate" fires useESignGuard → captures password + reason,
 *     posts them as query params to /activate (Part-11 attestation).
 *   • A draft is editable: add/remove transitions inline. The active
 *     version is read-only; the server rejects transition edits on it
 *     with a bad-request.
 */

const RECORD_TYPES = ['CAPA', 'DEVIATION', 'INCIDENT', 'MARKET_COMPLAINT', 'CHANGE_CONTROL'];

// QMS statuses — duplicated locally rather than imported from a backend
// source so a new record-type-specific enum doesn't pollute this surface.
const STATUSES = [
  'DRAFT', 'OPEN', 'IN_PROGRESS', 'PENDING_REVIEW',
  'PENDING_VERIFICATION', 'REJECTED', 'CLOSED', 'CANCELLED',
];

const AdminWorkflowTab = () => {
  const [recordType, setRecordType] = useState('INCIDENT');
  const [defs, setDefs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [transitions, setTransitions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);

  // dialogs
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftNarrative, setDraftNarrative] = useState('');
  const [draftErr, setDraftErr] = useState(null);

  const [txDialog, setTxDialog] = useState(null); // { fromStatus, toStatus, actionLabel, roleGate, requireEsign, sortOrder }
  const [txErr, setTxErr] = useState(null);

  const esign = useESignGuard();

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listWorkflowsApi();
      setDefs(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workflow definitions.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const filteredDefs = useMemo(
    () => defs.filter((d) => d.recordType === recordType),
    [defs, recordType],
  );
  const selected = useMemo(
    () => filteredDefs.find((d) => d.id === selectedId) || null,
    [filteredDefs, selectedId],
  );

  // Auto-select the active version (fallback: highest version) when the
  // record type changes.
  useEffect(() => {
    if (filteredDefs.length === 0) { setSelectedId(null); return; }
    const active = filteredDefs.find((d) => d.active);
    setSelectedId((active || filteredDefs[0]).id);
  }, [recordType, filteredDefs]);

  // Fetch transitions whenever a definition is picked.
  useEffect(() => {
    if (!selectedId) { setTransitions([]); return; }
    setTxLoading(true);
    listTransitionsApi(selectedId)
      .then(({ data }) => setTransitions(data?.data || []))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load transitions.'))
      .finally(() => setTxLoading(false));
  }, [selectedId]);

  const openDraft = () => {
    setDraftName(''); setDraftNarrative(''); setDraftErr(null);
    setDraftOpen(true);
  };

  const submitDraft = async () => {
    if (!draftName.trim()) { setDraftErr('Name is required.'); return; }
    setDraftErr(null);
    try {
      const { data } = await createWorkflowDraftApi({
        recordType, name: draftName.trim(), narrative: draftNarrative.trim() || null,
      });
      setDraftOpen(false);
      await refresh();
      setSelectedId(data?.data?.id);
    } catch (err) { setDraftErr(err.response?.data?.message || 'Failed to create draft.'); }
  };

  const onActivate = () => {
    if (!selected) return;
    esign.request({
      meaning: `Activate workflow: ${selected.recordType} v${selected.version}`,
      recordRef: { type: 'WORKFLOW', id: selected.id, display: `${selected.recordType}·v${selected.version}` },
      action: async (password) => {
        const reason = window.prompt(
          `Activate workflow "${selected.name}" (v${selected.version}) for ${selected.recordType}?\n\n`
          + 'This changes which transitions are allowed across every live record of this type.\n\n'
          + 'Reason for activation:'
        );
        if (!reason || !reason.trim()) throw new Error('A reason is required.');
        await activateWorkflowApi(selected.id, password, reason.trim());
        await refresh();
      },
    });
  };

  const openTx = () => {
    setTxErr(null);
    setTxDialog({
      fromStatus: 'OPEN', toStatus: 'IN_PROGRESS', actionLabel: '', roleGate: '',
      requireEsign: false, sortOrder: (transitions.length + 1) * 10,
    });
  };

  const submitTx = async () => {
    if (!txDialog) return;
    if (!txDialog.actionLabel.trim()) { setTxErr('Action label is required.'); return; }
    if (txDialog.fromStatus === txDialog.toStatus) {
      setTxErr('From and To must differ.'); return;
    }
    setTxErr(null);
    try {
      await saveTransitionApi(selected.id, txDialog);
      setTxDialog(null);
      const { data } = await listTransitionsApi(selected.id);
      setTransitions(data?.data || []);
    } catch (err) { setTxErr(err.response?.data?.message || 'Failed to save transition.'); }
  };

  // Transitions are never deleted: a disabled transition stays listed and is ignored at runtime.
  const toggleTx = async (t) => {
    const turnOff = !t.disabled;
    try {
      await (turnOff ? disableTransitionApi(t.id) : enableTransitionApi(t.id));
      setTransitions((prev) => prev.map((x) => (x.id === t.id ? { ...x, disabled: turnOff } : x)));
    } catch (err) { setError(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.')); }
  };

  return (
    <Box>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700}>Workflow Designer</Typography>
        <Chip label="SUPER_ADMIN" size="small" variant="outlined" color="primary" />
        <Box sx={{ flex: 1 }} />
        <TextField
          select size="small" label="Record type"
          value={recordType} onChange={(e) => setRecordType(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          {RECORD_TYPES.map((rt) => <MenuItem key={rt} value={rt}>{rt}</MenuItem>)}
        </TextField>
        <TextField
          select size="small" label="Version"
          value={selectedId || ''} onChange={(e) => setSelectedId(Number(e.target.value))}
          sx={{ minWidth: 220 }}
          disabled={filteredDefs.length === 0}
        >
          {filteredDefs.map((d) => (
            <MenuItem key={d.id} value={d.id}>
              v{d.version} — {d.name} {d.active ? '(active)' : ''}
            </MenuItem>
          ))}
          {filteredDefs.length === 0 && <MenuItem disabled value="">No versions yet</MenuItem>}
        </TextField>
        <Tooltip title="Refresh"><IconButton onClick={refresh}><RefreshIcon /></IconButton></Tooltip>
        <Button variant="outlined" startIcon={<AddIcon />} onClick={openDraft}>
          New draft
        </Button>
        <Button
          variant="contained" color="success"
          startIcon={<ActivateIcon />}
          disabled={!selected || selected.active}
          onClick={onActivate}
        >
          Activate…
        </Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Activating a draft replaces the previous active version for this record type. Every subsequent
        move across every live record of that type will follow the new transitions. A Part-11 signature
        and reason are captured.
      </Typography>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      {selected && (
        <Paper sx={{ mb: 2, p: 2 }}>
          <Stack direction="row" spacing={2} alignItems="center">
            {selected.active
              ? <Chip icon={<ActiveIcon />} label={`ACTIVE — v${selected.version}`} color="success" />
              : <Chip icon={<DraftIcon />} label={`DRAFT — v${selected.version}`} />}
            <Typography variant="subtitle1" fontWeight={600}>{selected.name}</Typography>
            {selected.narrative && (
              <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                — {selected.narrative}
              </Typography>
            )}
            {selected.active && selected.activatedByName && (
              <Chip
                size="small" variant="outlined" sx={{ ml: 'auto' }}
                label={`Activated by ${selected.activatedByName}`}
              />
            )}
          </Stack>
        </Paper>
      )}

      {/* Transitions table */}
      <Paper>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle1" fontWeight={600}>Transitions</Typography>
          <Box sx={{ flex: 1 }} />
          <Button
            variant="outlined" size="small" startIcon={<AddIcon />}
            disabled={!selected || selected.active}
            onClick={openTx}
          >
            Add transition
          </Button>
        </Stack>
        <Divider />
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Order</TableCell>
              <TableCell>From</TableCell>
              <TableCell>→ To</TableCell>
              <TableCell>Action label</TableCell>
              <TableCell>Role gate</TableCell>
              <TableCell>E-sign</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(txLoading || loading) && <SkeletonTableRows rows={5} cols={7} />}
            {!txLoading && !loading && transitions.length === 0 && (
              <TableRow><TableCell colSpan={7} align="center">
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  No transitions defined on this version.
                </Typography>
              </TableCell></TableRow>
            )}
            {transitions.map((t) => (
              <TableRow key={t.id} sx={t.disabled ? { '& td': { color: 'text.disabled' }, opacity: 0.7 } : undefined}>
                <TableCell>
                  {t.sortOrder}
                  {t.disabled && <Chip size="small" variant="outlined" label="Disabled" sx={{ ml: 1, height: 20, fontSize: 11 }} />}
                </TableCell>
                <TableCell><Chip size="small" label={t.fromStatus} /></TableCell>
                <TableCell><Chip size="small" color="primary" label={t.toStatus} /></TableCell>
                <TableCell>{t.actionLabel}</TableCell>
                <TableCell>{t.roleGate || <em>any</em>}</TableCell>
                <TableCell>{t.requireEsign ? <Chip size="small" color="warning" label="required" /> : '—'}</TableCell>
                <TableCell align="right">
                  <Tooltip title={selected?.active ? 'Active definitions are read-only. Draft a new version to edit.' : t.disabled ? 'Enable transition' : 'Disable transition'}>
                    <span>
                      <IconButton
                        size="small" color={t.disabled ? 'success' : 'error'}
                        disabled={selected?.active}
                        onClick={() => toggleTx(t)}
                        aria-label={`${t.disabled ? 'Enable' : 'Disable'} transition ${t.actionLabel}`}
                      >
                        {t.disabled ? <EnableIcon fontSize="small" /> : <DisableIcon fontSize="small" />}
                      </IconButton>
                    </span>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* New draft dialog */}
      <Dialog open={draftOpen} onClose={() => setDraftOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>New {recordType} workflow draft</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              A new draft inherits no transitions from the active version — add them one by one.
              The server auto-assigns the next version number.
            </Typography>
            <TextField
              label="Name" fullWidth required autoFocus
              value={draftName} onChange={(e) => setDraftName(e.target.value)}
              placeholder={`${recordType} — revised review loop`}
            />
            <TextField
              label="Narrative (optional)" fullWidth multiline minRows={2}
              value={draftNarrative} onChange={(e) => setDraftNarrative(e.target.value)}
              placeholder="What's changing and why — becomes the change-log entry on activation."
            />
            {draftErr && <Alert severity="error">{draftErr}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDraftOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={submitDraft} disabled={!draftName.trim()}>Create draft</Button>
        </DialogActions>
      </Dialog>

      {/* Add-transition dialog */}
      <Dialog open={!!txDialog} onClose={() => setTxDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Add transition to v{selected?.version}</DialogTitle>
        <DialogContent>
          {txDialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Stack direction="row" spacing={2}>
                <TextField
                  select fullWidth required label="From status"
                  value={txDialog.fromStatus}
                  onChange={(e) => setTxDialog({ ...txDialog, fromStatus: e.target.value })}
                >
                  {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
                <TextField
                  select fullWidth required label="To status"
                  value={txDialog.toStatus}
                  onChange={(e) => setTxDialog({ ...txDialog, toStatus: e.target.value })}
                >
                  {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
              </Stack>
              <TextField
                label="Action label" fullWidth required
                value={txDialog.actionLabel}
                onChange={(e) => setTxDialog({ ...txDialog, actionLabel: e.target.value })}
                helperText="Shown on the stage-stepper button: e.g. Submit for review, Approve, Reject."
              />
              <TextField
                label="Role gate (optional)" fullWidth
                value={txDialog.roleGate}
                onChange={(e) => setTxDialog({ ...txDialog, roleGate: e.target.value })}
                helperText="Comma-separated role names that may fire this transition."
              />
              <Stack direction="row" spacing={2} alignItems="center">
                <TextField
                  type="number" label="Order" sx={{ width: 120 }}
                  value={txDialog.sortOrder}
                  onChange={(e) => setTxDialog({ ...txDialog, sortOrder: Number(e.target.value) || 0 })}
                />
                <TextField
                  select label="Require e-sign" sx={{ minWidth: 200 }}
                  value={txDialog.requireEsign ? 'yes' : 'no'}
                  onChange={(e) => setTxDialog({ ...txDialog, requireEsign: e.target.value === 'yes' })}
                >
                  <MenuItem value="no">No</MenuItem>
                  <MenuItem value="yes">Yes</MenuItem>
                </TextField>
              </Stack>
              {txErr && <Alert severity="error">{txErr}</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTxDialog(null)}>Cancel</Button>
          <Button variant="contained" onClick={submitTx}>Save transition</Button>
        </DialogActions>
      </Dialog>

      {esign.element}
    </Box>
  );
};

export default AdminWorkflowTab;
