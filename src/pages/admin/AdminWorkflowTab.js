import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Divider, Tabs, Tab,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  AddCircleOutline as AddIcon,
  PlayArrow as ActivateIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  CheckCircle as ActiveIcon,
  HourglassBottom as DraftIcon,
  EditOutlined as EditIcon,
  SettingsBackupRestore as BuiltInIcon,
  ArrowForward as ArrowIcon,
} from '@mui/icons-material';
import {
  listWorkflowsApi, listTransitionsApi, createWorkflowDraftApi,
  activateWorkflowApi, currentWorkflowApi, useBuiltInWorkflowApi as restoreBuiltInWorkflow, saveTransitionApi, disableTransitionApi, enableTransitionApi,
} from '../../api/workflowDesignerApi';
import useESignGuard from '../../hooks/useESignGuard';
import { SkeletonTableRows } from '../../components/ui';
import StatusChip, { statusText } from '../../components/StatusChip';

/**
 * Phase 4 Stage 9D — Admin workflow designer surface.
 *
 * SUPER_ADMIN only on the server. The UI itself guards nothing — if
 * a non-SUPER_ADMIN reaches this tab, the server returns 403 and the
 * errors render inline.
 *
 * Flow:
 *   • Pick a module. Its current workflow (active version, or the
 *     built-in flow when none is active) is shown stage by stage.
 *   • "Edit workflow" creates a draft that starts as a copy of it.
 *   • The View dropdown switches between the current workflow and
 *     every saved version.
 *   • "Activate" fires useESignGuard → captures password + reason,
 *     posts them as query params to /activate (Part-11 attestation).
 *   • A draft is editable: add, edit, disable transitions. The active
 *     version is read-only; the server rejects transition edits on it
 *     with a bad-request.
 */

const RECORD_TYPES = [
  { key: 'CAPA',             label: 'CAPA' },
  { key: 'DEVIATION',        label: 'Deviation' },
  { key: 'INCIDENT',         label: 'Incident' },
  { key: 'MARKET_COMPLAINT', label: 'Market Complaint' },
  { key: 'CHANGE_CONTROL',   label: 'Change Control' },
];
const CURRENT = 'current';

const MOVE_COLORS = { FORWARD: 'success', OPTION: 'info', BACK: 'warning', REJECT: 'error', CANCEL: 'default' };

/** Read-only picture of the live workflow: the main path, then every stage and its moves. */
const CurrentWorkflow = ({ flow }) => (
  <>
    <Paper sx={{ p: 2, mb: 2 }}>
      <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>Main path</Typography>
      <Stack direction="row" alignItems="center" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {flow.mainPath.map((status, i) => (
          <React.Fragment key={status}>
            {i > 0 && <ArrowIcon fontSize="small" color="disabled" />}
            <StatusChip status={status} />
          </React.Fragment>
        ))}
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        This is the route a record takes when every stage chooses Approve. Optional stages and
        send-backs are in the table below.
      </Typography>
    </Paper>
    <Paper sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Stage</TableCell>
            <TableCell>Action</TableCell>
            <TableCell>Goes to</TableCell>
            <TableCell>Who can do it</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {flow.stages.map((stage) => (stage.moves.length === 0 ? (
            <TableRow key={stage.status}>
              <TableCell><StatusChip status={stage.status} /></TableCell>
              <TableCell colSpan={3} sx={{ color: 'text.secondary' }}>End of the workflow</TableCell>
            </TableRow>
          ) : stage.moves.map((m, i) => (
            <TableRow key={`${stage.status}-${m.toStatus}`}>
              {i === 0 && (
                <TableCell rowSpan={stage.moves.length} sx={{ verticalAlign: 'top' }}>
                  <StatusChip status={stage.status} />
                </TableCell>
              )}
              <TableCell>
                <Chip size="small" variant="outlined" color={MOVE_COLORS[m.kind]} label={m.actionLabel} />
              </TableCell>
              <TableCell>{statusText(m.toStatus)}</TableCell>
              <TableCell>{m.performedBy}{m.roleGate ? ` + role: ${m.roleGate}` : ''}</TableCell>
            </TableRow>
          ))))}
        </TableBody>
      </Table>
    </Paper>
  </>
);

const AdminWorkflowTab = () => {
  const [recordType, setRecordType] = useState('CAPA');
  const [defs, setDefs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(CURRENT);
  const [flow, setFlow] = useState(null);
  const wantedType = useRef('CAPA');
  const [transitions, setTransitions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);

  // dialogs
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftNarrative, setDraftNarrative] = useState('');
  const [draftErr, setDraftErr] = useState(null);

  const [txDialog, setTxDialog] = useState(null); // { fromStatus, toStatus, actionLabel, roleGate, requireEsign, sortOrder }
  const [txErr, setTxErr] = useState(null);

  const [switchDialog, setSwitchDialog] = useState(null); // { title, text, button, meaning, recordRef, run }
  const [switchReason, setSwitchReason] = useState('');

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

  const loadFlow = useCallback(async (type) => {
    wantedType.current = type;
    setFlow(null);
    try {
      const { data } = await currentWorkflowApi(type);
      if (wantedType.current === type) setFlow(data?.data || null);
    } catch (err) {
      if (wantedType.current === type) setError(err.response?.data?.message || 'Failed to load the current workflow.');
    }
  }, []);

  useEffect(() => { loadFlow(recordType); }, [recordType, loadFlow]);

  const pickType = (type) => { setSelectedId(CURRENT); setRecordType(type); };

  // Fetch transitions whenever a saved version is picked.
  useEffect(() => {
    setTransitions([]);
    if (selectedId === CURRENT) return undefined;
    let stale = false;
    setTxLoading(true);
    listTransitionsApi(selectedId)
      .then(({ data }) => { if (!stale) setTransitions(data?.data || []); })
      .catch((err) => { if (!stale) setError(err.response?.data?.message || 'Failed to load transitions.'); })
      .finally(() => { if (!stale) setTxLoading(false); });
    return () => { stale = true; };
  }, [selectedId]);

  const typeLabel = RECORD_TYPES.find((t) => t.key === recordType)?.label;
  const statuses = (flow?.stages || []).map((x) => x.status);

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

  // Both switches change the rules for live records: confirm, give a reason, then sign.
  const askSwitch = (cfg) => { setSwitchReason(''); setSwitchDialog(cfg); };

  const onActivate = () => askSwitch({
    title: `Activate v${selected.version} for ${typeLabel}?`,
    text: `"${selected.name}" will replace the current ${typeLabel} workflow for every existing record.`,
    button: 'Activate',
    meaning: `Activate workflow: ${recordType} v${selected.version}`,
    recordRef: `${recordType}·v${selected.version}`,
    run: (password, reason) => activateWorkflowApi(selected.id, password, reason),
  });

  const onUseBuiltIn = () => askSwitch({
    title: `Use the built-in ${typeLabel} workflow?`,
    text: `v${flow.version} — ${flow.name} will stop applying to every existing ${typeLabel} record. `
      + 'It stays in the list and can be activated again.',
    button: 'Use built-in workflow',
    meaning: `Use built-in workflow: ${recordType}`,
    recordRef: `${recordType}·v${flow.version}`,
    run: (password, reason) => restoreBuiltInWorkflow(recordType, password, reason),
  });

  const confirmSwitch = () => {
    const { run, meaning, recordRef } = switchDialog;
    const reason = switchReason.trim();
    setSwitchDialog(null);
    esign.request({
      meaning,
      recordRef,
      action: async (password) => {
        await run(password, reason);
        await Promise.all([refresh(), loadFlow(recordType)]);
        setSelectedId(CURRENT);
      },
    });
  };

  const openTx = () => {
    setTxErr(null);
    setTxDialog({
      fromStatus: '', toStatus: '', actionLabel: '', roleGate: '',
      requireEsign: true, sortOrder: Math.max(0, ...transitions.map((t) => t.sortOrder)) + 10,
    });
  };

  const editTx = (t) => {
    setTxErr(null);
    setTxDialog({
      id: t.id, fromStatus: t.fromStatus, toStatus: t.toStatus, actionLabel: t.actionLabel,
      roleGate: t.roleGate || '', expression: t.expression, requireEsign: t.requireEsign, sortOrder: t.sortOrder,
    });
  };

  const submitTx = async () => {
    if (!txDialog) return;
    if (!txDialog.fromStatus || !txDialog.toStatus) { setTxErr('Choose both statuses.'); return; }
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
          select size="small" label="View"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          sx={{ minWidth: 260 }}
        >
          <MenuItem value={CURRENT}>Current workflow</MenuItem>
          {filteredDefs.map((d) => (
            <MenuItem key={d.id} value={d.id}>
              v{d.version} — {d.name} {d.active ? '(active)' : ''}
            </MenuItem>
          ))}
        </TextField>
        <Tooltip title="Refresh">
          <IconButton aria-label="Refresh" onClick={() => { refresh(); loadFlow(recordType); }}><RefreshIcon /></IconButton>
        </Tooltip>
        {selectedId === CURRENT && flow?.source === 'CUSTOM' && (
          <Button variant="outlined" startIcon={<BuiltInIcon />} onClick={onUseBuiltIn}>
            Use built-in workflow
          </Button>
        )}
        {selected && !selected.active ? (
          <Button variant="contained" color="success" startIcon={<ActivateIcon />} onClick={onActivate}>
            Activate…
          </Button>
        ) : (
          <Button variant="contained" startIcon={<EditIcon />} onClick={openDraft} disabled={!flow}>
            Edit workflow
          </Button>
        )}
      </Stack>

      <Tabs
        value={recordType} onChange={(_, v) => pickType(v)}
        variant="scrollable" scrollButtons="auto"
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {RECORD_TYPES.map((t) => <Tab key={t.key} value={t.key} label={t.label} />)}
      </Tabs>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {selected && !selected.active
          ? `This draft is not live. Activating it replaces the current ${typeLabel} workflow for every existing record. If all moves from a status are disabled, that status keeps its built-in moves.`
          : 'To change this workflow, choose Edit workflow. You get a draft copy to work on; nothing changes for live records until you activate it.'}
      </Typography>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      {selectedId === CURRENT && !flow && !error && (
        <Paper><Table size="small"><TableBody><SkeletonTableRows rows={6} cols={4} /></TableBody></Table></Paper>
      )}
      {selectedId === CURRENT && flow && (
        <>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
            <Chip
              icon={<ActiveIcon />} color="success"
              label={flow.source === 'CUSTOM' ? `Live: v${flow.version} — ${flow.name}` : 'Live: built-in workflow'}
            />
            {flow.activatedByName && (
              <Typography variant="body2" color="text.secondary">Activated by {flow.activatedByName}</Typography>
            )}
          </Stack>
          <CurrentWorkflow flow={flow} />
        </>
      )}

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

      {/* Transitions of a saved version */}
      {selected && <Paper sx={{ overflowX: 'auto' }}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle1" fontWeight={600}>Transitions</Typography>
          <Box sx={{ flex: 1 }} />
          <Button
            variant="outlined" size="small" startIcon={<AddIcon />}
            disabled={selected.active}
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
                <TableCell><StatusChip status={t.fromStatus} /></TableCell>
                <TableCell><StatusChip status={t.toStatus} /></TableCell>
                <TableCell>{t.actionLabel}</TableCell>
                <TableCell>{t.roleGate || <em>usual role</em>}</TableCell>
                <TableCell>{t.requireEsign ? <Chip size="small" color="warning" label="required" /> : '—'}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title={selected?.active ? 'Active versions are read-only.' : 'Edit transition'}>
                    <span>
                      <IconButton
                        size="small" disabled={selected?.active} onClick={() => editTx(t)}
                        aria-label={`Edit transition ${t.actionLabel}`}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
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
      </Paper>}

      {/* New draft dialog */}
      <Dialog open={draftOpen} onClose={() => setDraftOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Edit the {typeLabel} workflow</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              This creates a draft copy of the current {typeLabel} workflow for you to change.
              Live records are not affected until you activate it.
            </Typography>
            <TextField
              label="Name" fullWidth required autoFocus
              value={draftName} onChange={(e) => setDraftName(e.target.value)}
              placeholder={`${typeLabel} — revised review loop`}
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

      {/* Confirm a switch of the live workflow */}
      <Dialog open={!!switchDialog} onClose={() => setSwitchDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{switchDialog?.title}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{switchDialog?.text}</Typography>
          <TextField
            label="Reason" fullWidth required autoFocus multiline minRows={2}
            value={switchReason} onChange={(e) => setSwitchReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSwitchDialog(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirmSwitch} disabled={!switchReason.trim()}>
            {switchDialog?.button}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add-transition dialog */}
      <Dialog open={!!txDialog} onClose={() => setTxDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{txDialog?.id ? 'Edit transition in' : 'Add transition to'} v{selected?.version}</DialogTitle>
        <DialogContent>
          {txDialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Stack direction="row" spacing={2}>
                <TextField
                  select fullWidth required label="From status"
                  value={txDialog.fromStatus}
                  onChange={(e) => setTxDialog({ ...txDialog, fromStatus: e.target.value })}
                >
                  {statuses.map((s) => <MenuItem key={s} value={s}>{statusText(s)}</MenuItem>)}
                </TextField>
                <TextField
                  select fullWidth required label="To status"
                  value={txDialog.toStatus}
                  onChange={(e) => setTxDialog({ ...txDialog, toStatus: e.target.value })}
                >
                  {statuses.map((s) => <MenuItem key={s} value={s}>{statusText(s)}</MenuItem>)}
                </TextField>
              </Stack>
              <TextField
                label="Action label" fullWidth required
                value={txDialog.actionLabel}
                onChange={(e) => setTxDialog({ ...txDialog, actionLabel: e.target.value })}
                helperText="A name for this move, e.g. Forward to QA evaluation. A label starting with Forward is what Approve does."
              />
              <TextField
                label="Role gate (optional)" fullWidth
                value={txDialog.roleGate}
                onChange={(e) => setTxDialog({ ...txDialog, roleGate: e.target.value })}
                helperText="Comma-separated role names. Adds to the stage's usual role check; leave empty to keep just that."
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
