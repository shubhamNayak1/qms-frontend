import React, { useState, useEffect, useCallback } from 'react';
import {
  Typography, Grid, TextField, MenuItem, Stack, Button,
  Alert, FormControlLabel, Switch, Tooltip, Chip, Box,
} from '@mui/material';
import {
  Save as SaveIcon, ArrowForward as ForwardIcon, Cancel as RejectIcon,
} from '@mui/icons-material';
import {
  updateDeviationApi, approveDeviationApi, rejectDeviationApi, submitDeviationApi,
  closeDeviationApi, transitionDeviationApi,
  getInvestigationTechniquesApi,
} from '../../api/qmsApi';
import { listDeptCommentsApi } from '../../api/qmsCommonApi';
import QmsDepartmentCommentsSection from './QmsDepartmentCommentsSection';
import { useAuth } from '../../store/AuthContext';
import QmsDepartmentAttachmentsSection from './QmsDepartmentAttachmentsSection';
import { StageSection, StickyActionBar, findStageActor as flowFindStageActor, InitiatorSubmissionView, SendBackButton } from './LinearFlow';
import { formatDate, stripHtmlForRequired } from '../../utils/helpers';
import RichTextField from '../../components/RichTextField';
import { READ_ONLY_NOTE, liveActions, liveStages, missingExtra, sendBackTargets, coveredBySendBack, requiredOptionalNext } from './liveWorkflow';
import ExtraRequiredNote from './ExtraRequiredNote';
import SafeHtml from '../../components/SafeHtml';
import { EXTENSION_APPROVERS_NOTE } from './qmsConstants';

/**
 * DeviationStagePanel — stage-aware editable form for Deviation.
 *
 * Walks the Kedar-sir flow chart (May 2026):
 *
 *   DRAFT
 *     → PENDING_HOD          (HOD assessment + optional CAPA cross-link)
 *     → PENDING_QA_REVIEW (1) (QA invites depts)
 *         ↔ PENDING_DEPT_COMMENT
 *     → PENDING_QA_REVIEW (2) (QA sets site_head_required + customer_comment_required)
 *     → PENDING_RA_REVIEW + (optional) PENDING_CUSTOMER_COMMENT
 *     → (optional) PENDING_SITE_HEAD
 *     → PENDING_HEAD_QA       (Head QA approves)
 *     → PENDING_ATTACHMENTS   (each dept uploads; Head QA approves each row)
 *     → PENDING_VERIFICATION  (Investigation Summary)
 *     → CLOSED
 */

const STAGE_DESCRIPTORS = {
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  DRAFT: {
    title: 'Initiation',
    actor: 'Initiator',
    helper: 'Review what you captured below. When ready, click Submit for Review to forward the record to a peer reviewer.',
    /* P1 · Batch-7 — explicit reference fields alongside the existing
        productBatch. Lets the Initiator cite batch / AR / equipment / doc
        in dedicated slots (TRackQS convention) instead of lumping them
        into the Description. */
    fields: ['title','priority','deviationType','productBatch','batchNumber','arNumber','equipmentNo','documentNo','processArea','description'],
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
      'Carry out the initial + detailed investigation with root cause and attachments. Decide whether a CAPA is required and link the CAPA #.',
    /* P1 · Batch-7 — investigation-required flag at Area Incharge / HOD
        (previously only at QA). Lets HOD trigger the investigation track
        up-front instead of QA having to loop it back. */
    fields: ['riskAssessment', 'impactAssessment', 'investigationRequired', 'capaRequired', 'linkedCapaNumber'],
    primary: 'approve',
    primaryLabel: 'Review & forward to QA Evaluation',
  },
  PENDING_QA_REVIEW: {
    title: 'Evaluation by QA',
    actor: 'QA Reviewer',
    helper:
      'Two passes use this stage: pass 1 invites the cross-functional departments via the accordion below; pass 2 (after every dept fills) sets Site Head Required + Customer Comment Required and forwards to RA. Your "Approve" button forwards to RA — the secondary button invites depts for the first pass.',
    fields: ['siteHeadRequired', 'customerCommentRequired'],
    primary: 'approve',
    primaryLabel: 'Forward to RA Evaluation',
    secondary: { kind: 'transition', target: 'PENDING_DEPT_COMMENT', label: 'Invite Departments for Comment' },
  },
  PENDING_DEPT_COMMENT: {
    title: 'Department-Wise Comments',
    actor: 'HOD of each invited department',
    helper:
      'Each invited dept HOD fills their feedback in the accordion below. Once every row is COMPLETED, the QA Reviewer clicks "Back to QA Evaluation" — the forward button stays disabled until then.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Back to QA Evaluation',
    secondary: null,
  },
  PENDING_RA_REVIEW: {
    title: 'Evaluation by RA',
    actor: 'RA member',
    helper: 'Capture the regulatory commentary on this Deviation, then forward.',
    fields: ['regulatorySubmissionRequired', 'regulatorySubmissionReference', 'comments'],
    primary: 'approve',
    // When QA asked for a customer comment or the Site Head, the record goes
    // there next and the button says so; otherwise to Head QA.
    primaryLabel: 'Approve & forward to Head QA',
    secondary: { kind: 'transition', target: 'PENDING_CUSTOMER_COMMENT', label: 'Route Customer Comment' },
  },
  PENDING_CUSTOMER_COMMENT: {
    title: 'Customer Comment',
    actor: 'Customer Representative',
    helper: 'Capture the customer\'s response, then forward to Site Head (if required) or Head QA.',
    fields: ['customerRepresentative', 'customerComment'],
    primary: 'approve',
    primaryLabel: 'Approve & forward to Head QA',
  },
  PENDING_SITE_HEAD: {
    title: 'Site Head Concurrence',
    actor: 'Site Head',
    helper: 'Record the Site Head concurrence in the comment below, then forward to Head QA.',
    // The comment is the concurrence; `comments` holds the RA's text.
    fields: [],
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
      'Each responsible dept uploads their supporting attachment. Head QA approves every row. Once all rows are APPROVED the record can move to Investigation Summary — the backend blocks it otherwise.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Forward to Investigation Summary',
  },
  PENDING_VERIFICATION: {
    title: 'Investigation Summary',
    actor: 'Originating dept HOD',
    helper:
      'Compile the closure cover-sheet narrative — the final Investigation Summary printed alongside this Deviation.',
    /* P1 · Batch-11 — investigation phase marker (I/II/III) at the
        Investigation Summary stage so the investigator declares which
        phase the narrative is at. */
    fields: ['investigationPhase', 'investigationTechniqueCode', 'impactedBatches', 'investigationSummary'],
    primary: 'close',
    primaryLabel: 'Close Deviation',
    secondary: { kind: 'transition', target: 'PENDING_ATTACHMENTS', label: 'Send back to Attachments' },
  },
};

// Stage 15A (Batch-7) — module-scoped cache for the 10-row technique
// catalogue so the Investigation stage doesn't re-fetch on every render.
let _invTechCache = null;
let _invTechPromise = null;
const useInvestigationTechniques = () => {
  const [list, setList] = useState(_invTechCache || []);
  useEffect(() => {
    if (_invTechCache) return;
    if (!_invTechPromise) {
      _invTechPromise = getInvestigationTechniquesApi()
        .then((r) => { _invTechCache = r.data?.data || []; return _invTechCache; })
        .catch(() => { _invTechCache = []; return _invTechCache; });
    }
    _invTechPromise.then((arr) => setList(arr));
  }, []);
  return list;
};

// ── Field renderer ─────────────────────────────────────────────────
const FieldEditor = ({ name, form, setForm }) => {
  const set = (val) => setForm((p) => ({ ...p, [name]: val }));
  const v = form[name] ?? '';
  const techniques = useInvestigationTechniques();

  switch (name) {
    case 'investigationPhase':
      return (
        <Grid item xs={12} md={6}>
          <TextField
            select fullWidth size="small"
            label="Investigation phase"
            value={v || ''}
            onChange={(e) => set(e.target.value || null)}
            helperText="Phase I preliminary, Phase II root cause, Phase III impact and CAPA."
          >
            <MenuItem value=""><em>— Not yet marked —</em></MenuItem>
            <MenuItem value="PHASE_I">Phase I — Preliminary / fact-finding</MenuItem>
            <MenuItem value="PHASE_II">Phase II — Root-cause analysis</MenuItem>
            <MenuItem value="PHASE_III">Phase III — Impact + CAPA scope</MenuItem>
          </TextField>
        </Grid>
      );
    case 'investigationRequired':
      return (
        <Grid item xs={12} md={6}>
          <TextField
            select fullWidth size="small"
            label="Investigation required"
            value={v === true ? 'YES' : v === false ? 'NO' : ''}
            onChange={(e) => set(e.target.value === 'YES' ? true : e.target.value === 'NO' ? false : null)}
            helperText="Area Incharge / HOD call — ticks on to trigger the full investigation track."
          >
            <MenuItem value=""><em>— Not yet decided —</em></MenuItem>
            <MenuItem value="YES">Yes — full investigation</MenuItem>
            <MenuItem value="NO">No — summary close-out only</MenuItem>
          </TextField>
        </Grid>
      );
    case 'impactedBatches':
      return (
        <Grid item xs={12}>
          <TextField
            fullWidth multiline minRows={2}
            label="Impacted batches (optional)"
            value={v || ''}
            onChange={(e) => set(e.target.value)}
            placeholder="One batch per line, or comma-separated."
            helperText="List every batch screened for the same excursion. The primary batch above stays authoritative for grids."
          />
        </Grid>
      );
    case 'investigationTechniqueCode':
      return (
        <Grid item xs={12} md={6}>
          <TextField
            select fullWidth size="small"
            label="Investigation technique"
            value={v || ''}
            onChange={(e) => set(e.target.value)}
            helperText={techniques.length === 0
              ? 'Loading catalogue…'
              : 'Pick the technique used to arrive at the root cause.'}
          >
            <MenuItem value=""><em>— Not set —</em></MenuItem>
            {techniques.map((t) => (
              <MenuItem key={t.code} value={t.code}>{t.label}</MenuItem>
            ))}
          </TextField>
        </Grid>
      );
    case 'riskAssessment':
      return (
        <Grid item xs={12}>
          <RichTextField label="Risk Assessment" value={v} onChange={set} placeholder="Capture the risk assessment narrative…" />
        </Grid>
      );
    case 'impactAssessment':
      return (
        <Grid item xs={12}>
          <RichTextField label="Impact Assessment" value={v} onChange={set} placeholder="Affected batches, regulatory exposure, customer impact…" />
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
                     helperText="Generated when CAPA Required is on. Will be cross-linked on the CAPA record."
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
    case 'customerCommentRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Customer Comment Required"
          />
        </Grid>
      );
    case 'regulatorySubmissionRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Regulatory Submission Required"
          />
        </Grid>
      );
    case 'regulatorySubmissionReference':
      return form.regulatorySubmissionRequired ? (
        <Grid item xs={6}>
          <TextField label="Submission Reference" fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     placeholder="Dossier number, country, etc."
                     inputProps={{ autoComplete: 'off' }} />
        </Grid>
      ) : null;
    case 'customerRepresentative':
      return (
        <Grid item xs={6}>
          <TextField label="Customer Representative" fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     placeholder="Customer's contact name"
                     inputProps={{ autoComplete: 'off' }} />
        </Grid>
      );
    case 'customerComment':
      return (
        <Grid item xs={12}>
          <RichTextField label="Customer Response / Feedback" value={v} onChange={set} placeholder="What the customer said about the deviation…" />
        </Grid>
      );
    case 'comments':
      return (
        <Grid item xs={12}>
          <RichTextField label="Comments / Concurrence" value={v} onChange={set} placeholder="Recorded on the audit trail." />
        </Grid>
      );
    case 'approvalComments':
      return (
        <Grid item xs={12}>
          <RichTextField label="Approval Narrative" value={v} onChange={set} placeholder="Final approval narrative recorded on the printed cover sheet." />
        </Grid>
      );
    case 'investigationSummary':
      return (
        <Grid item xs={12}>
          <RichTextField label="Investigation Summary" required
                         value={v} onChange={set}
                         placeholder="Closure cover-sheet narrative — root cause, actions taken, evidence references." />
        </Grid>
      );
    default:
      return null;
  }
};

// ──────────────────────────────────────────────────────────────────
const DeviationStagePanel = ({ record, onUpdated }) => {
  const { user: currentUser } = useAuth();
  const status = record?.status;
  const live   = liveActions(record, STAGE_DESCRIPTORS[status]);
  const desc   = live.desc;

  const [form, setForm]       = useState({});
  const [comment, setComment] = useState('');
  const [saving, setSaving]   = useState(false);
  const [rejecting, setRejecting] = useState(false);
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError]     = useState(null);

  const [deptComments, setDeptComments] = useState([]);

  useEffect(() => {
    if (!record || !desc) { setForm({}); setComment(''); return; }
    const BOOL_FIELDS = new Set([
      'capaRequired', 'siteHeadRequired', 'customerCommentRequired',
      'regulatorySubmissionRequired',
    ]);
    const fresh = {};
    desc.fields.forEach((f) => {
      fresh[f] = record[f] ?? (BOOL_FIELDS.has(f) ? false : '');
    });
    setForm(fresh);
    setComment('');
    setError(null);
  }, [record?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Round-M (2026-06-27) tester CC-Point-1 · follow-up:
  // Live-refresh + broaden coverage to PENDING_QA_REVIEW so QA can
  // invite depts from Phase 1 with the same fresh state as CC.
  const refreshDeptComments = useCallback(() => {
    if (!record?.id) { setDeptComments([]); return; }
    if (status !== 'PENDING_QA_REVIEW' && status !== 'PENDING_DEPT_COMMENT') {
      setDeptComments([]); return;
    }
    listDeptCommentsApi('deviation', record.id)
      .then(({ data }) => setDeptComments((data?.data || []).filter((r) => !r.voided)))   // voided requests no longer count
      .catch(() => setDeptComments([]));
  }, [record?.id, status]);
  useEffect(() => { refreshDeptComments(); }, [refreshDeptComments]);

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

  // Fields this stage must fill before it can forward (mirrors the
  // backend StageRequiredFields check).
  const FORWARD_REQUIRED = {
    PENDING_HOD: [['riskAssessment', 'Risk Assessment'], ['impactAssessment', 'Impact Assessment']],
    PENDING_VERIFICATION: [['investigationSummary', 'Investigation Summary']],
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

    // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: Save Draft
    // skips the remark requirement; Submit-for-Review still needs one.
    if (action !== 'saveDraft' && !stripHtmlForRequired(comment)) {
      setError('A comment is required for this action — it is recorded on the audit trail.');
      return;
    }

    const flag = action === 'reject'    ? setRejecting
              : action === 'saveDraft'  ? setSavingDraft
                                        : setSaving;
    flag(true);
    try {
      if (status === 'DRAFT' && (action === 'submit' || action === 'saveDraft')) {
        await updateDeviationApi(record.id, {
          title:         form.title         ?? record.title,
          priority:      form.priority      ?? record.priority,
          deviationType: form.deviationType ?? '',
          productBatch:  form.productBatch  ?? '',
          batchNumber:   form.batchNumber   ?? '',
          arNumber:      form.arNumber      ?? '',
          equipmentNo:   form.equipmentNo   ?? '',
          documentNo:    form.documentNo    ?? '',
          processArea:   form.processArea   ?? '',
          description:   form.description   ?? '',
        });
      }

      if (status !== 'DRAFT' && (desc.fields.length > 0 || status === 'PENDING_HEAD_QA')) {
        const payload = {
          title:    record.title,
          priority: record.priority,
          ...form,
        };
        // Round-4 G5: at Head QA the workflow Remark IS the Approval Comment.
        if (status === 'PENDING_HEAD_QA' && action === 'approve') {
          payload.approvalComments = comment.trim();
        }
        await updateDeviationApi(record.id, payload);
      }

      switch (action) {
        // Round-M — DRAFT actions.
        case 'submit':
          await submitDeviationApi(record.id, comment.trim());
          break;
        case 'saveDraft':
          break;
        case 'approve':
          await approveDeviationApi(record.id, comment.trim());
          break;
        case 'close':
          await closeDeviationApi(record.id, comment.trim());
          break;
        case 'reject':
          await rejectDeviationApi(record.id, comment.trim());
          break;
        case 'resend':
          await transitionDeviationApi(record.id, {
            targetStatus: 'DRAFT',
            comment: comment.trim(),
          });
          break;
        case 'moveTo':
          await transitionDeviationApi(record.id, { targetStatus: moveTarget, comment: comment.trim() });
          break;
        case 'transition':
          await transitionDeviationApi(record.id, {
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

  // ── Round-4 L5 linear-flow ──────────────────────────────────────
  const DEV_STAGES = liveStages([
    { key: 'DRAFT',                  title: 'Initiation' },
    // Round-L: peer-review gate.
    { key: 'PENDING_REVIEW',         title: 'Peer Review' },
    { key: 'PENDING_HOD',            title: 'HOD Assessment' },
    { key: 'PENDING_QA_REVIEW',      title: 'QA Evaluation' },
    { key: 'PENDING_DEPT_COMMENT',   title: 'Department-Wise Comments',
      optional: true, skipReason: deptComments.length === 0 ? 'No departments invited' : null },
    { key: 'PENDING_RA_REVIEW',      title: 'RA Evaluation' },
    { key: 'PENDING_CUSTOMER_COMMENT', title: 'Customer Comment',
      optional: true, skipReason: record?.customerCommunicationRequired === false ? 'Customer Comm. = No' : null },
    { key: 'PENDING_SITE_HEAD',      title: 'Site Head',
      optional: true, skipReason: record?.siteHeadRequired === false ? 'Site Head Req. = No' : null },
    { key: 'PENDING_HEAD_QA',        title: 'Approval by Head QA' },
    { key: 'PENDING_ATTACHMENTS',    title: 'Department Attachments',
      optional: true, skipReason: !deptComments.some((c) => c.actionRequired) ? 'No dept flagged Action Required' : null },
    { key: 'PENDING_VERIFICATION',   title: 'Verification' },
    { key: 'CLOSED',                 title: 'Closed' },
  ], record);
  const devCurrentIdx = DEV_STAGES.findIndex((s) => s.key === status);
  const devStageState = (stage, idx) => {
    if (stage.optional && stage.skipReason && idx < devCurrentIdx) return 'skipped';
    if (idx === devCurrentIdx) return stage.key === 'CLOSED' ? 'terminal' : 'current';
    return idx < devCurrentIdx ? 'past' : 'future';
  };
  const devStageActor = (stage) => {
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

  const devRoBody = (key) => {
    switch (key) {
      case 'DRAFT': return (
        <Grid container spacing={1}>
          {record.deviationType && <Grid item xs={6}><Typography variant="body2"><strong>Type:</strong> {record.deviationType}</Typography></Grid>}
          {record.productBatch && <Grid item xs={6}><Typography variant="body2"><strong>Product / Batch:</strong> {record.productBatch}</Typography></Grid>}
          {record.processArea && <Grid item xs={6}><Typography variant="body2"><strong>Process Area:</strong> {record.processArea}</Typography></Grid>}
          {record.batchNumber && <Grid item xs={6}><Typography variant="body2"><strong>Batch No.:</strong> {record.batchNumber}</Typography></Grid>}
          {record.arNumber && <Grid item xs={6}><Typography variant="body2"><strong>AR No.:</strong> {record.arNumber}</Typography></Grid>}
          {record.equipmentNo && <Grid item xs={6}><Typography variant="body2"><strong>Equipment No.:</strong> {record.equipmentNo}</Typography></Grid>}
          {record.documentNo && <Grid item xs={6}><Typography variant="body2"><strong>Document / SOP No.:</strong> {record.documentNo}</Typography></Grid>}
          <Grid item xs={12}>{roHtml('Description', record.description)}</Grid>
          {record.impactAssessment && <Grid item xs={12}><Typography variant="body2"><strong>Impact:</strong> {record.impactAssessment}</Typography></Grid>}
        </Grid>
      );
      case 'PENDING_HOD': return <>{roHtml('Risk Assessment', record.riskAssessment)}{roHtml('Impact Assessment', record.impactAssessment)}</>;
      case 'PENDING_QA_REVIEW': return null;
      case 'PENDING_RA_REVIEW': return (
        <Typography variant="body2">
          Regulatory Submission Required: <strong>{record.regulatorySubmissionRequired == null ? 'Not recorded'
            : record.regulatorySubmissionRequired ? 'Yes' : 'No'}</strong>
          {record.regulatorySubmissionRequired && record.regulatorySubmissionReference && ` · ${record.regulatorySubmissionReference}`}
        </Typography>
      );
      case 'PENDING_CUSTOMER_COMMENT': return (
        <>
          {record.customerRepresentative && <Typography variant="body2"><strong>Customer Representative:</strong> {record.customerRepresentative}</Typography>}
          {roHtml('Customer Response', record.customerComment)}
        </>
      );
      case 'PENDING_HEAD_QA': return null;
      case 'PENDING_VERIFICATION': return roHtml('Investigation Summary', record.investigationSummary);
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
      <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>Workflow Progress</Typography>

      {DEV_STAGES.map((stage, idx) => {
        const state = devStageState(stage, idx);
        if (state === 'future') return null;
        const stamp = devStageActor(stage) || {};
        return (
          <StageSection key={stage.key}
            title={stage.title} state={state}
            actor={stamp.actor} when={stamp.when}
            skippedReason={state === 'skipped' ? stage.skipReason : null}
          >
            {state === 'current' ? (
              <Typography variant="body2" color="text.secondary">{desc.helper}</Typography>
            ) : state === 'skipped' ? null : (
              <>
                {devRoBody(stage.key)}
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
          This Deviation is <strong>{ageDays} days old</strong> — past the 30-day SLA.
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
                · Each invited dept HOD must fill their row before this can be sent back to QA.
              </Typography>
            )}
          </Stack>
        </Alert>
      )}

      {/* PENDING_ATTACHMENTS — dept upload + Head QA approval inline. */}
      {status === 'PENDING_ATTACHMENTS' && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentAttachmentsSection
            commonSlug="deviation"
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
            commonSlug="deviation"
            recordId={record.id}
            currentUser={currentUser}
            recordTargetDate={record?.targetCompletionDate}
            onChange={refreshDeptComments}
            frozen={status !== 'PENDING_QA_REVIEW'}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: Initiator-
          editable fields at DRAFT. Past Initiation section keeps the
          read-only view via the past-stage renderer above. */}
      {status === 'DRAFT' && (
        <Box sx={{ mb: 2 }}>
          <InitiatorSubmissionView
            record={record}
            commonSlug="deviation"
            editable={live.canEdit}
            form={form}
            setForm={setForm}
            isResend={(record?.resendCount ?? 0) > 0}
            editableFields={[
              { key: 'title',         label: 'Title',           type: 'text',     xs: 12, required: true },
              { key: 'priority',      label: 'Priority',        type: 'select',   xs: 6,
                options: ['LOW','MEDIUM','HIGH','CRITICAL'] },
              { key: 'deviationType', label: 'Deviation Type',  type: 'text',     xs: 6 },
              { key: 'productBatch',  label: 'Product / Batch', type: 'text',     xs: 6 },
              /* P1 · Batch-7 — explicit refs. */
              { key: 'batchNumber',   label: 'Batch No.',       type: 'text',     xs: 6 },
              { key: 'arNumber',      label: 'AR No.',          type: 'text',     xs: 6 },
              { key: 'equipmentNo',   label: 'Equipment No.',   type: 'text',     xs: 6 },
              { key: 'documentNo',    label: 'Document / SOP No.', type: 'text',  xs: 6 },
              { key: 'processArea',   label: 'Process Area',    type: 'text',     xs: 6 },
              { key: 'description',   label: 'Description',     type: 'richtext', xs: 12 },
            ]}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) — DRAFT edits rendered by
          InitiatorSubmissionView above, not here. */}
      <ExtraRequiredNote record={record} form={form} />
      {status !== 'DRAFT' && desc.fields.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {desc.fields.map((f) => (
            <FieldEditor key={f} name={f} form={form} setForm={setForm} />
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
                disabled={saving || savingDraft || rejecting}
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
              disabled={saving || savingDraft || rejecting || !stripHtmlForRequired(comment) || blockForward}
            >
              {saving ? 'Saving…' : (detour?.label || desc.primaryLabel)}
            </Button>
          </span>
        </Tooltip>
        )}

        {live.extras.filter((m) => m.to !== detour?.toStatus).map((m) => (
          <Button key={m.to} variant="outlined" onClick={() => submit('moveTo', m.to)}
                  disabled={saving || rejecting || !stripHtmlForRequired(comment)}>
            {m.label}
          </Button>
        ))}

        {desc.secondary && desc.secondary.target !== detour?.toStatus && !coveredBySendBack(record, desc.secondary.target) && (
          <Button variant="outlined" onClick={() => submit('transition')}
                  disabled={saving || rejecting || !stripHtmlForRequired(comment)}>
            {desc.secondary.label}
          </Button>
        )}

        <SendBackButton record={record} moduleKey="deviation" disabled={saving || rejecting}
          onSubmit={async (targetStatus, reason) => {
            await transitionDeviationApi(record.id, { targetStatus, comment: reason });
            await onUpdated?.();
          }} />

        {status === 'PENDING_HOD' && !live.edited && !sendBackTargets(record) && (
          <Tooltip title="Send back to Initiator — record returns to DRAFT (not REJECTED)">
            <span>
              <Button variant="outlined" color="warning"
                      onClick={() => submit('resend')}
                      disabled={saving || rejecting || !stripHtmlForRequired(comment)}>
                Send back to initiator
              </Button>
            </span>
          </Tooltip>
        )}

        {/* Step A (DRAFT / Initiation) is the initiator's own submission —
            rejecting your own in-progress deviation is nonsensical and
            TRACKQS doesn't offer it either. Use Cancel instead to kill
            a DRAFT record. */}
        {status !== 'DRAFT' && live.canReject && (
          <Tooltip title="Reject this record">
            <span>
              <Button
                variant="outlined" color="error"
                startIcon={<RejectIcon />}
                onClick={() => submit('reject')}
                disabled={saving || rejecting || !stripHtmlForRequired(comment)}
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

export default DeviationStagePanel;
