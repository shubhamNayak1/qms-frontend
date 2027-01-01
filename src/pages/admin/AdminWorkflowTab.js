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
  SaveOutlined as SaveIcon,
  SettingsBackupRestore as BuiltInIcon,
} from '@mui/icons-material';
import {
  listWorkflowsApi, listTransitionsApi, saveWorkflowDraftApi,
  activateWorkflowApi, currentWorkflowApi, useBuiltInWorkflowApi as restoreBuiltInWorkflow,
  workflowFieldsApi,
} from '../../api/workflowDesignerApi';
import useUnsavedGuard from '../../hooks/useUnsavedGuard';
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
 *   • "Edit workflow" starts a draft as a copy of it. Changes stay on
 *     screen until Save, which sends them all in one signed call.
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
const LEAVE = 'Discard your unsaved workflow changes?';
const NEW = 'new'; // a draft being made that has not been saved yet

const NOT_ONWARD = ['DRAFT', 'REJECTED', 'CANCELLED', 'REOPENED'];
const NOT_A_NEXT_STEP = [...NOT_ONWARD, 'DEVIATION_SPAWNED'];

// Step names inside generated button names; same wording as the server's.
const LABEL_NAMES = {
  PENDING_REVIEW: 'peer review', PENDING_DEPT_COMMENT: 'dept comments', PENDING_CUSTOMER_COMMENT: 'customer comment',
  PENDING_ATTACHMENTS: 'dept attachments', PENDING_VERIFICATION: 'verification',
  PENDING_CLOSURE: 'closure by the initiator', PENDING_FINAL_CLOSURE: 'final closure',
  PENDING_VERIFICATION_REVIEW: 'verification review', EFFECTIVENESS_PENDING: 'effectiveness check',
  EFFECTIVENESS_REVIEW: 'effectiveness review', EFFECTIVENESS_VERIFIED: 'effectiveness verified', EFFECTIVENESS_FAILED: 'not effective',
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
        performedBy: (liveMoves.find((m) => m.toStatus === t.toStatus)
        // A new move is made by whoever sends records on from this step.
        || liveMoves.find((m) => m.kind === 'FORWARD'))?.performedBy }))
        .sort((a, b) => (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || rank.indexOf(a.kind) - rank.indexOf(b.kind)),
    };
  });
};

/** What a record of a step looks like to compare a draft with the live flow. */
const fingerprint = (st) => JSON.stringify([
  st.moves.filter((m) => !m.disabled).map((m) => `${m.kind}|${m.toStatus}|${m.actionLabel}|${m.roleGate || ''}`).sort(),
  st.fields.map((f) => `${f.key}|${f.visible}|${f.required}`),
]);

/** The live flow as editable rows, the starting point of a new draft. */
const liveRows = (flow) => flow.stages.flatMap((st) => st.moves.map((m) => ({ ...m, fromStatus: st.status })))
  .map((m, i) => ({ fromStatus: m.fromStatus, toStatus: m.toStatus, actionLabel: m.actionLabel, roleGate: m.roleGate || '',
    requireEsign: m.requireEsign, sortOrder: (i + 1) * 10, disabled: false }));
const liveFields = (flow) => Object.fromEntries(flow.stages.map((st) => [st.status, st.fields]));

/** Field settings changed on screen but not saved, laid over the loaded ones. */
const withFieldEdits = (fields, edits) => Object.fromEntries(Object.entries(fields).map(([status, list]) => {
  const hidden = new Set();
  return [status, list.map((f) => {
    const own = edits[`${status}|${f.key}`] || f;
    const visible = own.visible && !hidden.has(f.dependsOn);
    if (!visible) hidden.add(f.key);
    return { ...f, visible, required: own.required && visible };
  })];
}));

const moveBody = (t) => ({ fromStatus: t.fromStatus, toStatus: t.toStatus, actionLabel: t.actionLabel,
  roleGate: t.roleGate || '', requireEsign: t.requireEsign, sortOrder: t.sortOrder, disabled: !!t.disabled });
const sameRows = (a, b) => JSON.stringify(a.map(moveBody)) === JSON.stringify(b.map(moveBody));

const AdminWorkflowTab = () => {
  const [recordType, setRecordType] = useState('CAPA');
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(CURRENT);
  const [flow, setFlow] = useState(null);
  const wantedType = useRef('CAPA');
  const [transitions, setTransitions] = useState([]);
  const [savedRows, setSavedRows] = useState([]);
  const [fields, setFields] = useState({});
  const [fieldEdits, setFieldEdits] = useState({}); // 'STATUS|key' → { visible, required }
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState(null);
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

  const editable = selectedId === NEW || (!!selected && !selected.active);
  const dirty = editable && (!sameRows(transitions, savedRows) || Object.keys(fieldEdits).length > 0);
  // eslint-disable-next-line no-alert
  const mayLeave = () => !dirty || window.confirm(LEAVE);

  useUnsavedGuard(dirty, LEAVE);

  const pickType = (type) => {
    if (type === recordType || !mayLeave()) return;
    setNotice(null); setSelectedId(CURRENT); setStep('DRAFT'); setRecordType(type);
  };
  const pickVersion = (id) => { if (mayLeave()) { setNotice(null); setSelectedId(id); } };

  /** Put rows and fields on screen as the saved state. */
  const load = (rows, form) => { setTransitions(rows); setSavedRows(rows); setFields(form); setFieldEdits({}); };

  // Fetch the buttons and forms whenever a saved version is picked.
  useEffect(() => {
    if (selectedId === NEW) return undefined;
    load([], {});
    if (selectedId === CURRENT) return undefined;
    let stale = false;
    setTxLoading(true);
    Promise.all([listTransitionsApi(selectedId), workflowFieldsApi(selectedId)])
      .then(([t, f]) => { if (!stale) load(t.data?.data || [], f.data?.data || {}); })
      .catch((err) => { if (!stale) setError(err.response?.data?.message || 'Failed to load this version.'); })
      .finally(() => { if (!stale) setTxLoading(false); });
    return () => { stale = true; };
  }, [selectedId, reload]);

  const typeLabel = RECORD_TYPES.find((t) => t.key === recordType)?.label;
  const statuses = (flow?.stages || []).map((x) => x.status);

  const stages = useMemo(() => {
    if (!flow) return [];
    return selectedId === CURRENT ? flow.stages : draftStages(flow, transitions, withFieldEdits(fields, fieldEdits));
  }, [flow, selectedId, transitions, fields, fieldEdits]);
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

  // Edits below change only what is on screen; Save sends them all together.

  // The next step is the first "forward" button of the step, so the chosen one
  // goes first and the old one becomes an ordinary "Route to" button.
  const setNext = (to) => setTransitions((prev) => {
    const mine = prev.filter((t) => t.fromStatus === step);
    const sortOrder = Math.min(0, ...mine.map((t) => t.sortOrder)) - 10;
    const chosen = { actionLabel: forwardLabel(step, to), sortOrder, disabled: false };
    const next = prev.map((t) => {
      if (t.fromStatus !== step) return t;
      if (t.toStatus === to) return { ...t, ...chosen };
      const wasForward = isForwardLabel(t.actionLabel) || t.actionLabel === forwardLabel(step, t.toStatus);
      return wasForward && t.toStatus !== 'CLOSED' ? { ...t, actionLabel: `Route to ${labelName(t.toStatus)}` } : t;
    });
    return mine.some((t) => t.toStatus === to) ? next
      : [...next, { fromStatus: step, toStatus: to, roleGate: '', requireEsign: true, ...chosen }];
  });

  const setField = (f, value) => setFieldEdits((prev) => {
    const next = { ...prev, [`${step}|${f.key}`]: { visible: value !== 'Hidden', required: value === 'Required' } };
    if (value !== 'Hidden' && !f.visible) {
      // Showing a switch again brings back the fields that were hidden with it.
      fields[step].filter((c) => c.dependsOn === f.key && !c.locked && !c.visible && !next[`${step}|${c.key}`])
        .forEach((c) => { next[`${step}|${c.key}`] = { visible: true, required: false }; });
    }
    // Back to how it was saved: nothing to save for this field.
    const was = fields[step].find((x) => x.key === f.key);
    const now = next[`${step}|${f.key}`];
    if (was.visible === now.visible && was.required === now.required) delete next[`${step}|${f.key}`];
    return next;
  });

  const startNew = () => {
    setNotice(null); setError(null);
    load(liveRows(flow), liveFields(flow));
    setSelectedId(NEW);
  };

  const discard = () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(LEAVE)) return;
    setTransitions(savedRows); setFieldEdits({});
  };

  /** The one call that saves everything; the password is asked once, by the API client. */
  const save = async (extra) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const { data } = await saveWorkflowDraftApi({
        recordType, ...extra,
        moves: transitions.map(moveBody),
        fields: Object.entries(fieldEdits).map(([key, v]) => {
          const [status, fieldKey] = key.split('|');
          return { status, fieldKey, ...v };
        }),
      });
      const saved = data.data;
      await refresh();
      setNotice(`Saved as draft v${saved.version}. It is not live until you activate it.`);
      setSelectedId(saved.id); setReload((n) => n + 1);
      return null;
    } catch (err) {
      return err.response?.data?.message || 'The changes were not saved.';
    } finally { setBusy(false); }
  };

  const onSave = async () => {
    if (selectedId === NEW) { setDraftName(''); setDraftNarrative(''); setDraftErr(null); setDraftOpen(true); return; }
    setError(await save({ id: selectedId }));
  };

  const submitDraft = async () => {
    if (!draftName.trim()) { setDraftErr('Name is required.'); return; }
    setDraftErr(null);
    const failed = await save({ name: draftName.trim(), narrative: draftNarrative.trim() || null });
    if (failed) setDraftErr(failed); else setDraftOpen(false);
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
      isNew: true, fromStatus: step, toStatus: '', actionLabel: '', roleGate: '',
      requireEsign: true, sortOrder: Math.max(0, ...transitions.map((t) => t.sortOrder)) + 10,
    });
  };

  const editTx = (t) => { setTxErr(null); setTxDialog({ ...t, roleGate: t.roleGate || '' }); };

  const submitTx = () => {
    const { isNew, fromStatus, toStatus } = txDialog;
    const label = txDialog.actionLabel.trim();
    if (!toStatus) { setTxErr('Choose where the button goes.'); return; }
    if (!label) { setTxErr('Button name is required.'); return; }
    const same = (t) => t.fromStatus === fromStatus && t.toStatus === toStatus;
    if (isNew && transitions.some(same)) {
      setTxErr(`This step already has a button to ${stepName(toStatus)}. Edit it, or turn it on.`); return;
    }
    const row = { fromStatus, toStatus, actionLabel: label, roleGate: txDialog.roleGate.trim(),
      requireEsign: txDialog.requireEsign, sortOrder: txDialog.sortOrder, disabled: !!txDialog.disabled };
    setTransitions((prev) => (isNew ? [...prev, row] : prev.map((t) => (same(t) ? { ...t, ...row } : t))));
    setTxDialog(null);
  };

  // Buttons are never deleted: one that is off stays listed and is ignored by records.
  const toggleTx = (m) => setTransitions((prev) => prev.map((t) => (
    t.fromStatus === m.fromStatus && t.toStatus === m.toStatus ? { ...t, disabled: !t.disabled } : t)));

  return (
    <Box>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700}>Workflow Designer</Typography>
        <Chip label="SUPER_ADMIN" size="small" variant="outlined" color="primary" />
        <Box sx={{ flex: 1 }} />
        <TextField
          select size="small" label="View"
          value={selectedId}
          onChange={(e) => pickVersion(e.target.value)}
          sx={{ minWidth: 260 }}
        >
          <MenuItem value={CURRENT}>Current workflow</MenuItem>
          {selectedId === NEW && <MenuItem value={NEW}>New draft (not saved)</MenuItem>}
          {filteredDefs.map((d) => (
            <MenuItem key={d.id} value={d.id}>
              v{d.version} — {d.name} {d.active ? '(active)' : ''}
            </MenuItem>
          ))}
        </TextField>
        <Tooltip title="Refresh">
          <IconButton aria-label="Refresh" 
            onClick={() => { if (mayLeave()) { if (selectedId === NEW) setSelectedId(CURRENT); refresh(); loadFlow(recordType); setReload((n) => n + 1); } }}><RefreshIcon /></IconButton>
        </Tooltip>
        {selectedId === CURRENT && flow?.source === 'CUSTOM' && (
          <Button variant="outlined" startIcon={<BuiltInIcon />} onClick={onUseBuiltIn}>
            Use built-in workflow
          </Button>
        )}
        {editable ? (
          <>
            {selectedId === NEW && !dirty && (
              <Button color="inherit" onClick={() => setSelectedId(CURRENT)}>Cancel</Button>
            )}
            {selected && (
              <Tooltip title={dirty ? 'Save your changes first' : ''}>
                <span>
                  <Button variant="contained" color="success" startIcon={<ActivateIcon />} onClick={onActivate} disabled={dirty || busy}>
                    Activate…
                  </Button>
                </span>
              </Tooltip>
            )}
          </>
        ) : (
          <Button variant="contained" startIcon={<EditIcon />} onClick={startNew} disabled={!flow}>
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
        {editable
          ? `This draft is not live. Click a step to change its next step, buttons and form fields, then choose Save once to keep all your changes. Activating the draft applies it to every existing ${typeLabel} record. • marks a step that differs from the live workflow.`
          : 'Click a step to see who acts, its buttons and its form fields. To change them, choose Edit workflow: you work on a draft copy, and live records change only when you activate it.'}
      </Typography>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {dirty && (
        <Alert severity="warning" sx={{ mb: 2, position: 'sticky', top: 72, zIndex: 3, alignItems: 'center' }}
          action={(
            <Stack direction="row" spacing={1}>
              <Button size="small" color="inherit" onClick={discard} disabled={busy}>Discard changes</Button>
              <Button size="small" variant="contained" startIcon={<SaveIcon />} onClick={onSave} disabled={busy}>
                {busy ? 'Saving…' : 'Save'}
              </Button>
            </Stack>
          )}>
          You have unsaved changes. Save once when you are done.
        </Alert>
      )}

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
            <Box sx={{ position: { lg: 'sticky' }, top: { lg: 140 }, maxHeight: { lg: 'calc(100vh - 160px)' }, overflowY: { lg: 'auto' } }}>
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
        <DialogTitle>Save the {typeLabel} workflow</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              All your changes are saved together as a new draft version.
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
          <Button variant="contained" onClick={submitDraft} disabled={!draftName.trim() || busy}>Save draft</Button>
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
        <DialogTitle>{txDialog?.isNew ? 'Add button' : 'Edit button'}: {stepName(txDialog?.fromStatus)}</DialogTitle>
        <DialogContent>
          {txDialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                select fullWidth required label="Goes to" disabled={!txDialog.isNew}
                helperText={txDialog.isNew ? '' : 'To send records elsewhere, turn this button off and add another.'}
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
          <Button variant="contained" onClick={submitTx}>Done</Button>
        </DialogActions>
      </Dialog>

      {esign.element}
    </Box>
  );
};

export default AdminWorkflowTab;
