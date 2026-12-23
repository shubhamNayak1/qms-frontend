import React, { useState, useEffect, useCallback } from 'react';
import {
  Paper, Typography, Grid, TextField, MenuItem, Stack, Button,
  Alert, FormControlLabel, Switch, Tooltip, Chip, Box,
} from '@mui/material';
import {
  Save as SaveIcon, ArrowForward as ForwardIcon, Cancel as RejectIcon,
  CallSplit as SpawnIcon,
} from '@mui/icons-material';
import {
  updateIncidentApi, approveIncidentApi, rejectIncidentApi, submitIncidentApi,
  closeIncidentApi, transitionIncidentApi,
  spawnDeviationFromIncidentApi,
} from '../../api/qmsApi';
import { listDeptCommentsApi } from '../../api/qmsCommonApi';
import { useAuth } from '../../store/AuthContext';
import QmsDepartmentAttachmentsSection from './QmsDepartmentAttachmentsSection';
import QmsDepartmentCommentsSection from './QmsDepartmentCommentsSection';
import { StageSection, StickyActionBar, findStageActor as flowFindStageActor, InitiatorSubmissionView, SendBackButton } from './LinearFlow';
import { formatDate, stripHtmlForRequired } from '../../utils/helpers';
import RichTextField from '../../components/RichTextField';
import { READ_ONLY_NOTE, canGo, liveActions, liveStages, missingExtra, sendBackTargets, coveredBySendBack, requiredOptionalNext } from './liveWorkflow';
import ExtraRequiredNote from './ExtraRequiredNote';
import SafeHtml from '../../components/SafeHtml';
import { EXTENSION_APPROVERS_NOTE } from './qmsConstants';

/**
 * IncidentStagePanel — stage-aware editable form for Incident.
 *
 * Walks the Kedar-sir flow chart. Four end-to-end paths are encoded:
 *
 *   1. Lab + Retesting Required
 *      DRAFT → PENDING_HOD → PENDING_QA_REVIEW → [Site Head?] → Head QA
 *            → Attachments → Verification → Closed
 *   2. Lab + No Retesting
 *      Same as 1 but the QA stage captures "Abnormality in Proposed RA".
 *   3. General + No Deviation
 *      DRAFT → PENDING_HOD → PENDING_QA_REVIEW ↔ PENDING_DEPT_COMMENT
 *            → [Site Head?] → Head QA → Attachments → Verification → Closed
 *   4. General + Deviation Required
 *      DRAFT → PENDING_HOD → PENDING_QA_REVIEW → DEVIATION_SPAWNED (terminal)
 *      A fresh Deviation is spawned with parent_incident_id = this Incident.
 *
 * The panel renders the same status sequence for all paths but adapts the
 * visible fields and secondary buttons based on the record's branching
 * flags (incidentSubType, retestingRequired, deviationRequired,
 * siteHeadRequired).
 */

const STAGE_DESCRIPTORS = {
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  DRAFT: {
    title: 'Initiation',
    actor: 'Initiator',
    helper: 'Review what you captured below. When ready, click Submit for Review to forward the record to a peer reviewer.',
    fields: ['title','priority','incidentSubType','incidentType','severity','location','description'],
    requiredFields: ['title'],
    primary: 'submit',
    primaryLabel: 'Submit for Review',
  },
  // Round-L (2026-06-26): peer-review gate (see CAPA notes).
  PENDING_REVIEW: {
    title: 'Peer Review',
    actor: 'Department Reviewer',
    helper: 'Verify the details captured by the Initiator below. Forward to HOD when correct, or send back to the Initiator for edits.',
    fields: [],
    requiredFields: [],
    primary: 'approve',
    primaryLabel: 'Submit to HOD',
    secondary: { kind: 'transition', target: 'DRAFT', label: 'Send back to Initiator' },
  },
  PENDING_HOD: {
    title: 'HOD Assessment',
    actor: 'HOD of originating dept',
    helper:
      'Carry out the initial + detailed investigation with root cause and attachments. Pick the branching flags: Retesting Required (Lab) or Deviation Required (General). Optionally link a CAPA.',
    // Fields shown depend on sub-type — handled by the renderer.
    fields: [
      'incidentSubType', 'severity',
      'retestingRequired', 'deviationRequired',
      'investigationDetails',
      'riskAssessment',
      'capaRequired', 'linkedCapaNumber',
    ],
    primary: 'approve',
    primaryLabel: 'Review & forward to QA Evaluation',
  },
  PENDING_QA_REVIEW: {
    title: 'Assessment by QA',
    actor: 'QA Reviewer',
    helper:
      'Evaluate the Incident. On the General path you can invite cross-functional departments for comment. On the Lab + No-Retesting path, capture the "Abnormality in Proposed RA" narrative. Set Site Head Required if the change is high-impact. If a Deviation is required, click "Spawn Deviation" — this Incident terminates and the Deviation continues.',
    fields: ['siteHeadRequired', 'abnormalityRemedialAction'],
    primary: 'approve',
    primaryLabel: 'Approve & forward to Head QA',
    secondary: { kind: 'transition', target: 'PENDING_DEPT_COMMENT', label: 'Invite Departments for Comment' },
  },
  PENDING_DEPT_COMMENT: {
    title: 'Department-Wise Comments',
    actor: 'HOD of each invited department',
    helper:
      'Each invited dept HOD fills their feedback in the accordion below. Once every row is COMPLETED, the QA Reviewer clicks "Back to QA Evaluation".',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Back to QA Evaluation',
    secondary: null,
  },
  PENDING_SITE_HEAD: {
    title: 'Site Head Concurrence',
    actor: 'Site Head',
    helper: 'Record the Site Head concurrence, then forward to Head QA.',
    fields: ['comments'],
    primary: 'approve',
    primaryLabel: 'Concurrence & forward to Head QA',
  },
  PENDING_HEAD_QA: {
    title: 'Approval by Head QA',
    actor: 'Head of QA',
    // Round-4 G5 (=Round-3 R26): the workflow Remark IS the Approval Comment.
    helper:
      'Final approval. Record the Approval Comment, then approve and forward.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Approve & forward to Department Attachments',
    secondary: { kind: 'transition', target: 'PENDING_QA_REVIEW', label: 'Send back to QA' },
  },
  PENDING_ATTACHMENTS: {
    title: 'Department Attachments',
    actor: 'Responsible departments + Head QA',
    helper:
      'Each responsible dept uploads their supporting attachment. Head QA approves every row. Once all rows are APPROVED the record can move to Verification — the backend blocks it otherwise.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Forward to Verification',
  },
  PENDING_VERIFICATION: {
    title: 'Verification',
    actor: 'Originating dept HOD',
    helper: 'Capture the verification narrative — what was confirmed and how.',
    fields: ['verificationNarrative'],
    primary: 'close',
    primaryLabel: 'Close Incident',
    secondary: { kind: 'transition', target: 'PENDING_ATTACHMENTS', label: 'Send back to Attachments' },
  },
};

const FieldEditor = ({ name, form, setForm, record }) => {
  const set = (val) => setForm((p) => ({ ...p, [name]: val }));
  const v = form[name] ?? '';
  const isLab = (form.incidentSubType || record?.incidentSubType) === 'LABORATORY';
  const isGeneral = (form.incidentSubType || record?.incidentSubType) === 'GENERAL';

  switch (name) {
    case 'incidentSubType':
      return (
        <Grid item xs={6}>
          <TextField label="Sub-Type" select required fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     helperText="Drives the workflow path; immutable once HOD forwards.">
            {['LABORATORY', 'GENERAL'].map((c) => (
              <MenuItem key={c} value={c}>{c}</MenuItem>
            ))}
          </TextField>
        </Grid>
      );
    case 'severity':
      return (
        <Grid item xs={6}>
          <TextField label="Severity" select fullWidth value={v}
                     onChange={(e) => set(e.target.value)}>
            {['Minor', 'Major', 'Critical'].map((c) => (
              <MenuItem key={c} value={c}>{c}</MenuItem>
            ))}
          </TextField>
        </Grid>
      );
    case 'retestingRequired':
      return isLab ? (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Retesting Required (Lab branch fork)"
          />
        </Grid>
      ) : null;
    case 'deviationRequired':
      return isGeneral ? (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Deviation Required (General branch — spawns a Deviation)"
          />
        </Grid>
      ) : null;
    case 'investigationDetails':
      return (
        <Grid item xs={12}>
          <RichTextField label="Investigation Details" value={v} onChange={set} placeholder="Initial + detailed investigation notes…" />
        </Grid>
      );
    case 'riskAssessment':
      return (
        <Grid item xs={12}>
          <RichTextField label="Risk Assessment" value={v} onChange={set} placeholder="Capture the risk assessment narrative…" />
        </Grid>
      );
    case 'capaRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="CAPA Required"
          />
        </Grid>
      );
    case 'linkedCapaNumber':
      return form.capaRequired ? (
        <Grid item xs={6}>
          <TextField label="Linked CAPA #" fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     placeholder="e.g. CAPA-202504-0007"
                     helperText="CAPA cross-link generated at HOD Assessment."
                     inputProps={{ autoComplete: 'off' }} />
        </Grid>
      ) : null;
    case 'siteHeadRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Site Head Required"
          />
        </Grid>
      );
    case 'abnormalityRemedialAction':
      // Only relevant on the Lab + No-Retest path. Other paths skip it.
      const subType = form.incidentSubType || record?.incidentSubType;
      const showAbnormality =
            subType === 'LABORATORY' && record?.retestingRequired === false;
      return showAbnormality ? (
        <Grid item xs={12}>
          <RichTextField label="Abnormality in Proposed Remedial Action"
                         value={v} onChange={set}
                         placeholder="How will the lab handle the abnormality without retesting?"
                         helperText="Captured on the Lab + No-Retest path only." />
        </Grid>
      ) : null;
    case 'comments':
      return (
        <Grid item xs={12}>
          <RichTextField label="Comments / Concurrence" value={v} onChange={set} placeholder="Recorded on the audit trail." />
        </Grid>
      );
    case 'approvalComments':
      return (
        <Grid item xs={12}>
          <RichTextField label="Approval Narrative" value={v} onChange={set} placeholder="Allow continue or stop activity? Final approval narrative." />
        </Grid>
      );
    case 'verificationNarrative':
      return (
        <Grid item xs={12}>
          <RichTextField label="Verification Narrative" required
                         value={v} onChange={set}
                         placeholder="What was verified, how, with which evidence references." />
        </Grid>
      );
    default:
      return null;
  }
};

const IncidentStagePanel = ({ record, onUpdated }) => {
  const { user: currentUser } = useAuth();
  const status = record?.status;
  const live   = liveActions(record, STAGE_DESCRIPTORS[status]);
  const desc   = live.desc;

  const [form, setForm]       = useState({});
  const [comment, setComment] = useState('');
  const [saving, setSaving]   = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [spawning, setSpawning] = useState(false);
  const [error, setError]     = useState(null);
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  const [savingDraft, setSavingDraft] = useState(false);

  const [deptComments, setDeptComments] = useState([]);

  useEffect(() => {
    if (!record || !desc) { setForm({}); setComment(''); return; }
    const BOOL_FIELDS = new Set([
      'capaRequired', 'siteHeadRequired',
      'retestingRequired', 'deviationRequired',
    ]);
    const fresh = {};
    desc.fields.forEach((f) => {
      fresh[f] = record[f] ?? (BOOL_FIELDS.has(f) ? false : '');
    });
    setForm(fresh);
    setComment('');
    setError(null);
  }, [record?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Round-M (2026-06-27) follow-up: live-refresh dept list + also
  // fetch at PENDING_QA_REVIEW so QA sees invites appear immediately.
  const refreshDeptComments = useCallback(() => {
    if (!record?.id) { setDeptComments([]); return; }
    if (status !== 'PENDING_QA_REVIEW' && status !== 'PENDING_DEPT_COMMENT') {
      setDeptComments([]); return;
    }
    listDeptCommentsApi('incident', record.id)
      .then(({ data }) => setDeptComments((data?.data || []).filter((r) => !r.voided)))   // voided requests no longer count
      .catch(() => setDeptComments([]));
  }, [record?.id, status]);
  useEffect(() => { refreshDeptComments(); }, [refreshDeptComments]);

  // Terminal DEVIATION_SPAWNED — render a banner instead of an active panel.
  if (status === 'DEVIATION_SPAWNED') {
    return (
      <Paper variant="outlined" sx={{
          p: 2, mb: 2, borderLeft: '4px solid', borderLeftColor: 'success.main',
          borderRadius: 1.5, bgcolor: 'success.50',
        }}>
        <Stack direction="row" alignItems="baseline" spacing={1} flexWrap="wrap">
          <Typography variant="subtitle1" fontWeight={700}>Deviation Spawned</Typography>
          <Chip size="small" color="success" label="Terminal — Incident handed off" />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          This Incident terminated when QA confirmed it required a Deviation.
          The full lifecycle continues on the spawned Deviation:{' '}
          <strong>{record.spawnedDeviationNumber || `id ${record.spawnedDeviationId}`}</strong>.
        </Typography>
      </Paper>
    );
  }

  if (!desc) return null;

  const deptPending     = deptComments.filter((r) => r.status === 'PENDING').length;
  const deptTotal       = deptComments.length;
  const deptCompleted   = deptTotal - deptPending;
  const isDeptCommentStage = status === 'PENDING_DEPT_COMMENT';
  const blockForward       = isDeptCommentStage && deptPending > 0;

  const ageDays = record?.createdAt
    ? Math.floor((Date.now() - new Date(record.createdAt).getTime()) / (24 * 3600 * 1000))
    : null;
  const isLate = ageDays != null && ageDays > 30;
  const extApproved = (record?.targetDateExtensionStatus || '').toUpperCase() === 'APPROVED';
  const showSlaWarning = isLate && status !== 'CLOSED' && status !== 'CANCELLED' && !extApproved;

  // Three special secondary actions on PENDING_QA_REVIEW that depend on
  // the record's flags rather than the status alone.
  const showSpawnDeviation =
        status === 'PENDING_QA_REVIEW'
     && (record?.incidentSubType === 'GENERAL')
     && (record?.deviationRequired === true)
     && live.allows('DEVIATION_SPAWNED')
     && canGo(record, 'DEVIATION_SPAWNED');

  const showInviteDepts = !live.edited
     && status === 'PENDING_QA_REVIEW'
     && (record?.incidentSubType === 'GENERAL')
     && (record?.deviationRequired !== true)
     && canGo(record, 'PENDING_DEPT_COMMENT');

  // Fields this stage must fill before it can forward (mirrors the
  // backend StageRequiredFields check).
  const FORWARD_REQUIRED = {
    PENDING_HOD: [['investigationDetails', 'Investigation Details']],
    PENDING_VERIFICATION: [['verificationNarrative', 'Verification']],
  };
  const missingRequired = (FORWARD_REQUIRED[status] || [])
    .filter(([k]) => {
      const v = form[k] !== undefined ? form[k] : record?.[k];
      return v == null || (typeof v === 'string' && !stripHtmlForRequired(v));
    })
    .map(([, label]) => label)
    .concat(missingExtra(record, form));

  const detour = requiredOptionalNext(record, form);

  const submit = async (action, moveTarget) => {
    if (!record) return;
    setError(null);
    if (action === 'approve' && missingRequired.length > 0) {
      setError(`Fill in ${missingRequired.join(', ')} before forwarding.`);
      return;
    }

    // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
    if (action !== 'saveDraft' && !stripHtmlForRequired(comment)) {
      setError('A comment is required for this action — it is recorded on the audit trail.');
      return;
    }

    const flag = action === 'reject'    ? setRejecting
                : action === 'spawn'    ? setSpawning
                : action === 'saveDraft'? setSavingDraft
                                        : setSaving;
    flag(true);
    try {
      if (status === 'DRAFT' && (action === 'submit' || action === 'saveDraft')) {
        await updateIncidentApi(record.id, {
          title:           form.title           ?? record.title,
          priority:        form.priority        ?? record.priority,
          incidentSubType: form.incidentSubType ?? '',
          incidentType:    form.incidentType    ?? '',
          severity:        form.severity        ?? '',
          location:        form.location        ?? '',
          description:     form.description     ?? '',
        });
      }
      if (status !== 'DRAFT'
          && (desc.fields.length > 0 || status === 'PENDING_HEAD_QA') && action !== 'spawn') {
        const payload = {
          title:    record.title,
          priority: record.priority,
          ...form,
        };
        // Round-4 G5: at Head QA the workflow Remark IS the Approval Comment.
        if (status === 'PENDING_HEAD_QA' && action === 'approve') {
          payload.approvalComments = comment.trim();
        }
        await updateIncidentApi(record.id, payload);
      }

      switch (action) {
        // Round-M — DRAFT actions.
        case 'submit':
          await submitIncidentApi(record.id, comment.trim());
          break;
        case 'saveDraft':
          break;
        case 'approve':
          await approveIncidentApi(record.id, comment.trim());
          break;
        case 'close':
          await closeIncidentApi(record.id, comment.trim());
          break;
        case 'reject':
          await rejectIncidentApi(record.id, comment.trim());
          break;
        case 'resend':
          await transitionIncidentApi(record.id, {
            targetStatus: 'DRAFT',
            comment: comment.trim(),
          });
          break;
        case 'spawn':
          await spawnDeviationFromIncidentApi(record.id, comment.trim());
          break;
        case 'transitionDeptComment':
          await transitionIncidentApi(record.id, {
            targetStatus: 'PENDING_DEPT_COMMENT',
            comment: comment.trim(),
          });
          break;
        case 'moveTo':
          await transitionIncidentApi(record.id, { targetStatus: moveTarget, comment: comment.trim() });
          break;
        case 'transition':
          await transitionIncidentApi(record.id, {
            targetStatus: desc.secondary.target,
            comment: comment.trim(),
          });
          break;
        default:
          throw new Error('Unknown action');
      }
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed.');
    } finally {
      flag(false);
    }
  };

  // ── Round-4 L4 linear-flow ──────────────────────────────────────
  const INC_STAGES = liveStages([
    { key: 'DRAFT',                  title: 'Initiation' },
    // Round-L: peer-review gate.
    { key: 'PENDING_REVIEW',         title: 'Peer Review' },
    { key: 'PENDING_HOD',            title: 'HOD Assessment' },
    { key: 'PENDING_QA_REVIEW',      title: 'QA Evaluation' },
    { key: 'PENDING_DEPT_COMMENT',   title: 'Department-Wise Comments',
      optional: true,
      skipReason: deptComments.length === 0 ? 'No departments invited' : null },
    { key: 'PENDING_SITE_HEAD',      title: 'Site Head',
      optional: true,
      skipReason: record?.siteHeadRequired === false ? 'Site Head Required = No' : null },
    { key: 'PENDING_HEAD_QA',        title: 'Approval by Head QA' },
    { key: 'PENDING_ATTACHMENTS',    title: 'Department Attachments',
      optional: true,
      skipReason: !deptComments.some((c) => c.actionRequired) ? 'No department flagged Action Required' : null },
    { key: 'PENDING_VERIFICATION',   title: 'Verification' },
    { key: 'CLOSED',                 title: 'Closed' },
  ], record);
  const incCurrentIdx = INC_STAGES.findIndex((s) => s.key === status);
  const incStageState = (stage, idx) => {
    if (stage.optional && stage.skipReason && idx < incCurrentIdx) return 'skipped';
    if (idx === incCurrentIdx) return stage.key === 'CLOSED' ? 'terminal' : 'current';
    return idx < incCurrentIdx ? 'past' : 'future';
  };
  const incStageActor = (stage) => {
    if (stage.key === 'DRAFT') return { actor: record?.raisedByName || record?.createdBy, when: record?.createdAt };
    if (stage.key === 'CLOSED') return { actor: record?.approvedByName, when: record?.closedDate || record?.approvedAt };
    return flowFindStageActor(record?.statusHistory, [stage.key]);
  };
  const roHtml = (label, html) => (html && stripHtmlForRequired(String(html))) ? (
    <Box key={label} sx={{ mb: 1 }}>
      <Typography variant="caption" fontWeight={700} color="text.secondary"
                  textTransform="uppercase" letterSpacing={0.4}>{label}</Typography>
      <SafeHtml html={String(html)} />
    </Box>
  ) : null;

  const incRoBody = (key) => {
    switch (key) {
      case 'DRAFT': return (
        <Grid container spacing={1}>
          {record.incidentType && <Grid item xs={6}><Typography variant="body2"><strong>Incident Type:</strong> {record.incidentType}</Typography></Grid>}
          {record.incidentSubType && <Grid item xs={6}><Typography variant="body2"><strong>Sub-Type:</strong> {record.incidentSubType}</Typography></Grid>}
          {record.location && <Grid item xs={6}><Typography variant="body2"><strong>Location:</strong> {record.location}</Typography></Grid>}
          {record.occurrenceDate && <Grid item xs={6}><Typography variant="body2"><strong>Occurrence Date:</strong> {formatDate(record.occurrenceDate)}</Typography></Grid>}
          <Grid item xs={12}>
            {roHtml('Description', record.description)}
            {roHtml('Immediate Action', record.immediateAction)}
          </Grid>
        </Grid>
      );
      case 'PENDING_HOD': return <>{roHtml('Investigation Details', record.investigationDetails)}{roHtml('Risk Assessment', record.riskAssessment)}</>;
      case 'PENDING_QA_REVIEW': return roHtml('Abnormality / remedial action', record.abnormalityRemedialAction);
      case 'PENDING_SITE_HEAD': return roHtml('Site Head comment', record.comments);
      case 'PENDING_HEAD_QA': return null;
      case 'PENDING_VERIFICATION': return roHtml('Verification', record.verificationNarrative);
      case 'CLOSED': return (
        <Typography variant="body2" color="success.main">
          Record closed{record?.closedDate ? ` on ${formatDate(record.closedDate)}` : ''}.
        </Typography>
      );
      default: return null;
    }
  };

  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
        Workflow Progress {record?.incidentSubType && (
          <Chip size="small" sx={{ ml: 1 }} label={record.incidentSubType}
                color={record.incidentSubType === 'LABORATORY' ? 'info' : 'default'} />
        )}
      </Typography>

      {INC_STAGES.map((stage, idx) => {
        const state = incStageState(stage, idx);
        if (state === 'future') return null;
        const stamp = incStageActor(stage) || {};
        return (
          <StageSection key={stage.key}
            title={stage.title}
            state={state}
            actor={stamp.actor}
            when={stamp.when}
            skippedReason={state === 'skipped' ? stage.skipReason : null}
          >
            {state === 'current' ? (
              <Typography variant="body2" color="text.secondary">{desc.helper}</Typography>
            ) : state === 'skipped' ? null : (
              <>
                {incRoBody(stage.key)}
                {/* Round-L (2026-06-27): surface the transition Remark /
                    Justification captured when this past stage was
                    completed. Mirrors CC's H5 pattern. */}
                {stamp.comment && (
                  <Box sx={{ mt: 1.2, pt: 1, borderTop: '1px dashed', borderColor: 'divider' }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.4, color: 'text.secondary' }}>
                      REMARK / JUSTIFICATION
                    </Typography>
                    <SafeHtml html={stamp.comment} />
                  </Box>
                )}
              </>
            )}
          </StageSection>
        );
      })}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {showSlaWarning && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          This Incident is <strong>{ageDays} days old</strong> — past the 30-day SLA.
          Closure is blocked until a target-date extension is approved. {EXTENSION_APPROVERS_NOTE}{' '}
          Use the <em>Target Date Extension</em> panel below.
        </Alert>
      )}

      {isDeptCommentStage && (
        <Alert severity={blockForward ? 'warning' : 'success'} sx={{ mb: 2 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="body2">
              Department comments: <strong>{deptCompleted}</strong>/<strong>{deptTotal || 0}</strong> completed
            </Typography>
            {deptTotal === 0 && <Chip size="small" label="No departments invited yet" />}
            {blockForward && (
              <Typography variant="caption" color="text.secondary">
                · Each invited dept HOD must fill their row first.
              </Typography>
            )}
          </Stack>
        </Alert>
      )}

      {/* PENDING_ATTACHMENTS — dept upload + Head QA approval inline. */}
      {status === 'PENDING_ATTACHMENTS' && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentAttachmentsSection
            commonSlug="incident"
            rights={record.workflow}
            recordId={record.id}
            currentUser={currentUser}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) follow-up: inline dept-comments accordion
          at QA + Dept-Comment stages with live-refresh. */}
      {(status === 'PENDING_QA_REVIEW' || status === 'PENDING_DEPT_COMMENT')
        && record?.id && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentCommentsSection
            rights={record.workflow}
            commonSlug="incident"
            recordId={record.id}
            currentUser={currentUser}
            recordTargetDate={record?.targetCompletionDate}
            onChange={refreshDeptComments}
            frozen={status !== 'PENDING_QA_REVIEW'}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6. */}
      {status === 'DRAFT' && (
        <Box sx={{ mb: 2 }}>
          <InitiatorSubmissionView
            record={record}
            commonSlug="incident"
            editable={live.canEdit}
            form={form}
            setForm={setForm}
            isResend={(record?.resendCount ?? 0) > 0}
            editableFields={[
              { key: 'title',           label: 'Title',       type: 'text',     xs: 12, required: true },
              { key: 'priority',        label: 'Priority',    type: 'select',   xs: 6,
                options: ['LOW','MEDIUM','HIGH','CRITICAL'] },
              { key: 'incidentSubType', label: 'Sub-Type',    type: 'select',   xs: 6,
                options: ['LABORATORY','GENERAL'] },
              { key: 'incidentType',    label: 'Incident Type', type: 'select', xs: 6,
                options: ['Safety','Quality','Environmental','Equipment','Personnel'] },
              { key: 'severity',        label: 'Severity',    type: 'select',   xs: 6,
                options: ['Minor','Major','Critical'] },
              { key: 'location',        label: 'Location',    type: 'text',     xs: 12 },
              { key: 'description',     label: 'Description', type: 'richtext', xs: 12 },
            ]}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) — at DRAFT the Initiator-editable fields
          are rendered by InitiatorSubmissionView above; don't duplicate
          via FieldEditor here. */}
      <ExtraRequiredNote record={record} form={form} />
      {status !== 'DRAFT' && desc.fields.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {desc.fields.map((f) => (
            <FieldEditor key={f} name={f} form={form} setForm={setForm} record={record} />
          ))}
        </Grid>
      )}

      {/* Round-4 G5 (=Round-3 R26): at Head QA the field IS the Approval Comment. */}
      <Box sx={{ mb: 1.5 }}>
        <RichTextField
          label={status === 'PENDING_HEAD_QA' ? 'Approval Comment' : 'Remark / Justification'} required
          value={comment} onChange={setComment}
          placeholder={status === 'PENDING_HEAD_QA'
            ? 'Final approval narrative — captured as the record\'s Approval Comment and on the audit trail.'
            : 'Recorded on the audit trail as the actor\'s remark for this transition.'} />
      </Box>

      <StickyActionBar
        helperText={blockForward
          ? `${deptPending} department comment(s) still pending — forward is blocked.`
          : live.readOnly ? READ_ONLY_NOTE : null}
      >
        {/* Round-M (2026-06-27) — Save Draft at DRAFT. */}
        {status === 'DRAFT' && live.canEdit && (
          <Tooltip title="Save edits without forwarding — record stays at Initiation">
            <span>
              <Button
                variant="outlined" color="primary" startIcon={<SaveIcon />}
                onClick={() => submit('saveDraft')}
                disabled={saving || savingDraft || rejecting || spawning}
              >
                {savingDraft ? 'Saving…' : 'Save Draft'}
              </Button>
            </span>
          </Tooltip>
        )}

        {desc.primary && (
        <Tooltip title={blockForward
            ? `Cannot advance — ${deptPending} department comment(s) still pending`
            : ''}>
          <span>
            <Button
              variant="contained"
              startIcon={desc.primary === 'close' ? <SaveIcon /> : <ForwardIcon />}
              color={desc.primary === 'close' ? 'success' : 'primary'}
              onClick={() => submit(desc.primary)}
              disabled={saving || savingDraft || rejecting || spawning || !stripHtmlForRequired(comment) || blockForward}
            >
              {saving ? 'Saving…' : (detour?.label || desc.primaryLabel)}
            </Button>
          </span>
        </Tooltip>
        )}

        {/* PENDING_QA_REVIEW context-sensitive buttons */}
        {showSpawnDeviation && (
          <Tooltip title="Creates a Deviation linked to this Incident; this Incident terminates at DEVIATION_SPAWNED.">
            <span>
              <Button variant="outlined" color="warning" startIcon={<SpawnIcon />}
                      onClick={() => submit('spawn')}
                      disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}>
                {spawning ? 'Spawning…' : 'Spawn Deviation'}
              </Button>
            </span>
          </Tooltip>
        )}

        {showInviteDepts && (
          <Button variant="outlined" onClick={() => submit('transitionDeptComment')}
                  disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}>
            Invite Departments for Comment
          </Button>
        )}

        {live.extras.filter((m) => m.to !== detour?.toStatus).map((m) => (
          <Button key={m.to} variant="outlined" onClick={() => submit('moveTo', m.to)}
                  disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}>
            {m.label}
          </Button>
        ))}

        {desc.secondary && status !== 'PENDING_QA_REVIEW' && !coveredBySendBack(record, desc.secondary.target) && (
          <Button variant="outlined" onClick={() => submit('transition')}
                  disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}>
            {desc.secondary.label}
          </Button>
        )}

        <SendBackButton record={record} moduleKey="incident" disabled={saving || rejecting}
          onSubmit={async (targetStatus, reason) => {
            await transitionIncidentApi(record.id, { targetStatus, comment: reason });
            await onUpdated?.();
          }} />

        {status === 'PENDING_HOD' && !live.edited && !sendBackTargets(record) && (
          <Tooltip title="Send back to Initiator — record returns to DRAFT (not REJECTED)">
            <span>
              <Button variant="outlined" color="warning"
                      onClick={() => submit('resend')}
                      disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}>
                Send back to initiator
              </Button>
            </span>
          </Tooltip>
        )}

        {live.canReject && (
        <Tooltip title="Reject this record">
          <span>
            <Button
              variant="outlined" color="error"
              startIcon={<RejectIcon />}
              onClick={() => submit('reject')}
              disabled={saving || rejecting || spawning || !stripHtmlForRequired(comment)}
            >
              {rejecting ? 'Rejecting…' : 'Reject'}
            </Button>
          </span>
        </Tooltip>
        )}
      </StickyActionBar>
    </Box>
  );
};

export default IncidentStagePanel;
