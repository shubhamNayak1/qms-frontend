import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableBody, Switch, FormControlLabel,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Tabs, Tab,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  PlayArrow as ActivateIcon,
  CheckCircle as ActiveIcon,
  HourglassBottom as DraftIcon,
  EditOutlined as EditIcon,
  SettingsBackupRestore as BuiltInIcon,
} from '@mui/icons-material';
import {
  listWorkflowsApi, listTransitionsApi, createWorkflowDraftApi,
  activateWorkflowApi, currentWorkflowApi, useBuiltInWorkflowApi as restoreBuiltInWorkflow, saveTransitionApi, disableTransitionApi, enableTransitionApi,
  workflowFieldsApi, saveWorkflowFieldApi,
} from '../../api/workflowDesignerApi';
import useESignGuard from '../../hooks/useESignGuard';
import WorkflowFlowChart, { stepName } from './WorkflowFlowChart';
import WorkflowStepPanel from './WorkflowStepPanel';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 9D — Admin workflow designer surface.
 *
 * SUPER_ADMIN only on the server. The UI itself guards nothing — if
 * a non-SUPER_ADMIN reaches this tab, the server returns 403 and the
 * errors render inline.
 *
 * Flow:
 *   • Pick a module. Its current workflow (active version, or the
 *     built-in flow when none is active) is shown as a flow chart;
 *     clicking a step shows who acts, its buttons and its form fields.
 *   • "Edit workflow" creates a draft that starts as a copy of it.
 *   • The View dropdown switches between the current workflow and
 *     every saved version.
 *   • "Activate" fires useESignGuard → captures password + reason,
 *     posts them as query params to /activate (Part-11 attestation).
 *   • A draft is editable: next step, buttons and form fields. The active
 *     version is read-only; the server rejects edits on it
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

const NOT_ONWARD = ['DRAFT', 'REJECTED', 'CANCELLED', 'REOPENED'];
const NOT_A_NEXT_STEP = [...NOT_ONWARD, 'DEVIATION_SPAWNED'];

// Step names inside generated button names; same wording as the server's.
const LABEL_NAMES = {
  PENDING_REVIEW: 'peer review', PENDING_DEPT_COMMENT: 'dept comments', PENDING_CUSTOMER_COMMENT: 'customer comment',
  PENDING_ATTACHMENTS: 'dept attachments', PENDING_VERIFICATION: 'verification',
  PENDING_VERIFICATION_REVIEW: 'verification review', EFFECTIVENESS_PENDING: 'effectiveness check',
  EFFECTIVENESS_REVIEW: 'effectiveness review', EFFECTIVENESS_VERIFIED: 'effectiveness verified',
};
const labelName = (s) => LABEL_NAMES[s] || stepName(s);
const forwardLabel = (from, to) => (to === 'CLOSED' ? 'Close record'
  : `${from === 'DRAFT' ? 'Submit for' : 'Forward to'} ${labelName(to)}`);
const isForwardLabel = (label) => /^(approve|submit|send|send for review|forward.*)$/i.test((label || '').trim());

/** A draft's transitions in the shape of the live flow, using the server's rule for what Approve does. */
const draftStages = (flow, transitions, fields) => {
  const order = flow.stages.map((x) => x.status);
  return flow.stages.map(({ status, moves: liveMoves }) => {
    const rows = transitions.filter((t) => t.fromStatus === status).sort((a, b) => a.sortOrder - b.sortOrder);
    const on = rows.filter((t) => !t.disabled);
    const next = on.find((t) => isForwardLabel(t.actionLabel))
      || (status === 'CLOSED' ? null : on.find((t) => !NOT_ONWARD.includes(t.toStatus)));
    const kindOf = (t) => (t === next ? 'FORWARD' : t.toStatus === 'CANCELLED' ? 'CANCEL'
      : t.toStatus === 'REJECTED' ? 'REJECT'
        : t.toStatus !== 'REOPENED' && order.indexOf(t.toStatus) < order.indexOf(status) ? 'BACK' : 'OPTION');
    const rank = ['FORWARD', 'OPTION', 'BACK', 'REJECT', 'CANCEL'];
    return {
      status,
      fields: fields[status] || [],
      moves: rows.map((t) => ({ ...t, kind: kindOf(t),
        performedBy: liveMoves.find((m) => m.toStatus === t.toStatus)?.performedBy }))
        .sort((a, b) => (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || rank.indexOf(a.kind) - rank.indexOf(b.kind)),
    };
  });
};

/** What a record of a step looks like to compare a draft with the live flow. */
const fingerprint = (st) => JSON.stringify([
  st.moves.filter((m) => !m.disabled).map((m) => `${m.kind}|${m.toStatus}|${m.actionLabel}|${m.roleGate || ''}`).sort(),
  st.fields.map((f) => `${f.key}|${f.visible}|${f.required}`),
]);

const AdminWorkflowTab = () => {
  const [recordType, setRecordType] = useState('CAPA');
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(CURRENT);
  const [flow, setFlow] = useState(null);
  const wantedType = useRef('CAPA');
  const [transitions, setTransitions] = useState([]);
  const [fields, setFields] = useState({});
  const [txLoading, setTxLoading] = useState(false);
  const [step, setStep] = useState('DRAFT');
  const [showBacks, setShowBacks] = useState(false);
  const [busy, setBusy] = useState(false);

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
    setError(null);
    try {
      const { data } = await listWorkflowsApi();
      setDefs(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workflow definitions.');
    }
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

  const pickType = (type) => { setSelectedId(CURRENT); setStep('DRAFT'); setRecordType(type); };

  // Fetch transitions whenever a saved version is picked.
  useEffect(() => {
    setTransitions([]); setFields({});
    if (selectedId === CURRENT) return undefined;
    let stale = false;
    setTxLoading(true);
    Promise.all([listTransitionsApi(selectedId), workflowFieldsApi(selectedId)])
      .then(([t, f]) => { if (!stale) { setTransitions(t.data?.data || []); setFields(f.data?.data || {}); } })
      .catch((err) => { if (!stale) setError(err.response?.data?.message || 'Failed to load this version.'); })
      .finally(() => { if (!stale) setTxLoading(false); });
    return () => { stale = true; };
  }, [selectedId]);

  const typeLabel = RECORD_TYPES.find((t) => t.key === recordType)?.label;
  const statuses = (flow?.stages || []).map((x) => x.status);

  const editable = !!selected && !selected.active;
  const stages = useMemo(() => {
    if (!flow) return [];
    return selectedId === CURRENT ? flow.stages : draftStages(flow, transitions, fields);
  }, [flow, selectedId, transitions, fields]);
  const ready = !!flow && (selectedId === CURRENT || (!txLoading && transitions.length > 0));
  const changed = useMemo(() => new Set(!editable ? [] : stages.filter((st) => fingerprint(st)
    !== fingerprint(flow.stages.find((x) => x.status === st.status))).map((st) => st.status)), [editable, stages, flow]);

  const who = (status) => {
    if (status === 'DRAFT') return 'Initiator';
    const st = flow?.stages.find((x) => x.status === status);
    if (!st?.moves.length) return 'End';
    if (status === 'CLOSED') return 'Record is closed';
    const owner = (st.moves.find((m) => m.kind === 'FORWARD') || st.moves.find((m) => m.kind === 'OPTION') || st.moves[0]).performedBy;
    return owner === 'No specific role' ? 'Any user' : owner;
  };

  /** Run a change to the draft, then reload it. */
  const change = async (work) => {
    setBusy(true); setError(null);
    try { await work(); } catch (err) { setError(err.response?.data?.message || 'The change was not saved.'); }
    try {
      const [t, f] = await Promise.all([listTransitionsApi(selectedId), workflowFieldsApi(selectedId)]);
      setTransitions(t.data?.data || []); setFields(f.data?.data || {});
    } catch { setError('Could not reload this version. Choose Refresh.'); }
    setBusy(false);
  };

  // The next step is the first "forward" button of the step, so the chosen one
  // goes first and the old one becomes an ordinary "Route to" button.
  const setNext = (to) => change(async () => {
    const rows = transitions.filter((t) => t.fromStatus === step);
    const body = (t, over) => ({ id: t?.id, fromStatus: step, toStatus: t?.toStatus, actionLabel: t?.actionLabel,
      roleGate: t?.roleGate || '', expression: t?.expression, requireEsign: t?.requireEsign ?? true, sortOrder: t?.sortOrder, ...over });
    const old = rows.find((t) => t.toStatus === to);
    for (const t of rows) {
      if (t !== old && (isForwardLabel(t.actionLabel) || t.actionLabel === forwardLabel(step, t.toStatus)) && t.toStatus !== 'CLOSED') {
        // eslint-disable-next-line no-await-in-loop
        await saveTransitionApi(selected.id, body(t, { actionLabel: `Route to ${labelName(t.toStatus)}` }));
      }
    }
    await saveTransitionApi(selected.id, body(old, { toStatus: to, actionLabel: forwardLabel(step, to),
      sortOrder: Math.min(0, ...rows.map((t) => t.sortOrder)) - 10 }));
    if (old?.disabled) await enableTransitionApi(old.id);
  });

  const setField = (f, value) => change(() => saveWorkflowFieldApi(selected.id, {
    status: step, fieldKey: f.key, visible: value !== 'Hidden', required: value === 'Required',
  }));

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
      fromStatus: step, toStatus: '', actionLabel: '', roleGate: '',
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
    if (!txDialog.fromStatus || !txDialog.toStatus) { setTxErr('Choose where the button goes.'); return; }
    if (!txDialog.actionLabel.trim()) { setTxErr('Button name is required.'); return; }
    if (txDialog.fromStatus === txDialog.toStatus) {
      setTxErr('A button must go to another step.'); return;
    }
    setTxErr(null);
    try {
      await saveTransitionApi(selected.id, txDialog);
      setTxDialog(null);
      await change(async () => {});
    } catch (err) { setTxErr(err.response?.data?.message || 'Failed to save the button.'); }
  };

  // Buttons are never deleted: one that is off stays listed and is ignored by records.
  const toggleTx = (t) => change(() => (t.disabled ? enableTransitionApi(t.id) : disableTransitionApi(t.id)));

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
          ? `This draft is not live. Click a step to change its next step, buttons and form fields. Activating the draft applies it to every existing ${typeLabel} record. • marks a step that differs from the live workflow.`
          : 'Click a step to see who acts, its buttons and its form fields. To change them, choose Edit workflow: you work on a draft copy, and live records change only when you activate it.'}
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

      {selected && !ready && !error && (
        <Paper><Table size="small"><TableBody><SkeletonTableRows rows={6} cols={4} /></TableBody></Table></Paper>
      )}
      {ready && (
        <>
          <FormControlLabel sx={{ mb: 1 }} label="Show all send-backs"
            control={<Switch size="small" checked={showBacks} onChange={(e) => setShowBacks(e.target.checked)} />} />
          <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 400px' } }}>
            <WorkflowFlowChart stages={stages.map((st) => ({ ...st, moves: st.moves.filter((m) => !m.disabled) }))}
                               selected={step} onSelect={setStep} showBacks={showBacks} who={who} changed={changed} />
            <Box sx={{ position: { lg: 'sticky' }, top: { lg: 80 }, maxHeight: { lg: 'calc(100vh - 100px)' }, overflowY: { lg: 'auto' } }}>
              {stages.filter((st) => st.status === step).map((st) => (
                <WorkflowStepPanel key={st.status} stage={st} who={who(st.status)} editable={editable} busy={busy}
                  nextOptions={statuses.filter((x) => x !== step && !NOT_A_NEXT_STEP.includes(x) && !x.startsWith('EFFECTIVENESS'))}
                  onNext={setNext} onToggle={toggleTx} onEdit={editTx} onAdd={openTx} onField={setField} />
              ))}
            </Box>
          </Box>
        </>
      )}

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
        <DialogTitle>{txDialog?.id ? 'Edit button' : 'Add button'}: {stepName(txDialog?.fromStatus)}</DialogTitle>
        <DialogContent>
          {txDialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                select fullWidth required label="Goes to"
                value={txDialog.toStatus}
                onChange={(e) => setTxDialog({ ...txDialog, toStatus: e.target.value })}
              >
                {statuses.filter((s) => s !== txDialog.fromStatus).map((s) => <MenuItem key={s} value={s}>{stepName(s)}</MenuItem>)}
              </TextField>
              <TextField
                label="Button name" fullWidth required
                value={txDialog.actionLabel}
                onChange={(e) => setTxDialog({ ...txDialog, actionLabel: e.target.value })}
                helperText="For example: Send back to peer review."
              />
              <TextField
                label="Extra role needed (optional)" fullWidth
                value={txDialog.roleGate}
                onChange={(e) => setTxDialog({ ...txDialog, roleGate: e.target.value })}
                helperText="Role names separated by commas. The step's usual person must also hold one of them."
              />
              {txErr && <Alert severity="error">{txErr}</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTxDialog(null)}>Cancel</Button>
          <Button variant="contained" onClick={submitTx}>Save button</Button>
        </DialogActions>
      </Dialog>

      {esign.element}
    </Box>
  );
};

export default AdminWorkflowTab;
