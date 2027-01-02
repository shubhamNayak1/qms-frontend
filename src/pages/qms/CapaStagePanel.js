import React, { useState, useEffect, useCallback } from 'react';
import useClosingDays from './useClosingDays';
import {
  Paper, Typography, Grid, TextField, MenuItem, Stack, Button,
  Alert, FormControlLabel, Switch, Tooltip, Chip, Box,
} from '@mui/material';
import {
  Save as SaveIcon, ArrowForward as ForwardIcon, Cancel as RejectIcon,
} from '@mui/icons-material';
import {
  updateCapaApi, approveCapaApi, rejectCapaApi,
  closeCapaApi, transitionCapaApi, submitCapaApi,
} from '../../api/qmsApi';
import { listDeptCommentsApi } from '../../api/qmsCommonApi';
import { useAuth } from '../../store/AuthContext';
import QmsCapaAssessmentsSection from './QmsCapaAssessmentsSection';
import QmsDepartmentAttachmentsSection from './QmsDepartmentAttachmentsSection';
import QmsDepartmentCommentsSection from './QmsDepartmentCommentsSection';
import { StageSection, StickyActionBar, findStageActor as flowFindStageActor, InitiatorSubmissionView, SendBackButton } from './LinearFlow';
import { formatDate, stripHtmlForRequired } from '../../utils/helpers';
import RichTextField from '../../components/RichTextField';
import { PastStage, StageFields, leftStage } from './StageRecord';
import { draftForm, draftPayload, draftProblem, useDraftFields } from './draftFields';
import { READ_ONLY_NOTE, liveActions, liveStages, missingExtra, sendBackTargets, coveredBySendBack, requiredOptionalNext } from './liveWorkflow';
import { CLOSURE_START, finalClosure } from './closingStages';
import ExtraRequiredNote from './ExtraRequiredNote';
import SafeHtml from '../../components/SafeHtml';
import { EXTENSION_APPROVERS_NOTE } from './qmsConstants';
import { useRootCauseCategories } from './rootCauses';
import { inWords } from '../../utils/helpers';

/**
 * CapaStagePanel — stage-aware editable form for CAPA.
 *
 * Pre-closure path:
 *   DRAFT
 *    → PENDING_HOD              (Proposed CAPA — HOD's Initial Remedial + Preventive)
 *    → PENDING_QA_REVIEW (1)    (QA invites depts)
 *      ↔ PENDING_DEPT_COMMENT
 *    → PENDING_QA_REVIEW (2)    (QA sets siteHeadRequired)
 *    → [PENDING_SITE_HEAD]
 *    → PENDING_HEAD_QA          (approves / rejects)
 *    → PENDING_ATTACHMENTS      (each dept uploads + Head QA approves each)
 *    → PENDING_VERIFICATION     (HOD: Action Taken + Effective Document)
 *    → PENDING_VERIFICATION_REVIEW (QA Reviewer accepts the verification)
 *    → CLOSED                   (Head QA: sets assessment frequency + count)
 *
 * Post-closure effectiveness lifecycle (CAPA-only) — handled by
 * QmsCapaAssessmentsSection accordion below the panel:
 *   CLOSED → EFFECTIVENESS_PENDING ↔ EFFECTIVENESS_REVIEW → EFFECTIVENESS_VERIFIED
 */

const STAGE_DESCRIPTORS = {
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: DRAFT gains a
  // descriptor so the panel renders when the record is bounced back to
  // the Initiator. Fields listed here are the Initiator-editable ones;
  // Save Draft persists them, Submit for Review forwards to PEER Review.
  DRAFT: {
    title: 'Initiation',
    actor: 'Initiator',
    helper: 'Review what you captured below. When ready, click Submit for Review to forward the record to a peer reviewer in your department.',
    fields: [],   // the create form's fields, see draftFields.js
    requiredFields: ['title'],
    primary: 'submit',
    primaryLabel: 'Submit for Review',
  },
  // Round-L (2026-06-26): peer-review gate between DRAFT and PENDING_HOD.
  // A different user in the originating dept (is_dept_reviewer) verifies
  // the captured fields and forwards to HOD.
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
    title: 'Proposed CAPA by HOD',
    actor: 'HOD of originating dept',
    helper:
      'Capture the initial Remedial Action and Preventive Action with attachments. The CAPA is then sent to QA for evaluation.',
    fields: ['correctiveAction', 'preventiveAction', 'rootCause', 'rootCauseCategoryCodes'],
    requiredFields: ['correctiveAction', 'preventiveAction', 'rootCause'],
    primary: 'approve',
    primaryLabel: 'Review & forward to QA Evaluation',
  },
  PENDING_QA_REVIEW: {
    title: 'Evaluation by QA',
    actor: 'QA Reviewer',
    helper:
      'Evaluate the proposed CAPA. Invite other departments for comment if needed, set whether Site Head concurrence is required, then forward to Head QA or the Site Head.',
    fields: ['siteHeadRequired'],
    primary: 'approve',
    primaryLabel: 'Approve & forward to Head QA',
    secondary: { kind: 'transition', target: 'PENDING_DEPT_COMMENT', label: 'Invite Departments for Comment' },
  },
  PENDING_DEPT_COMMENT: {
    title: 'Department-Wise Comments',
    actor: 'HOD of each invited department',
    helper:
      'Each invited dept HOD fills their feedback in the accordion below. When every department has responded, QA returns the record to QA Evaluation.',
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
    // Round-4 G5 (=Round-3 R26): the workflow Remark / Justification IS
    // the Approval Comment at this stage — no separate field.
    helper:
      'Final approval of the proposed CAPA. Record the Approval Comment, then approve and forward.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Approve & forward to Department Attachments',
    secondary: { kind: 'transition', target: 'PENDING_QA_REVIEW', label: 'Send back to QA' },
  },
  PENDING_ATTACHMENTS: {
    title: 'Department Attachments',
    actor: 'Responsible departments + Head QA',
    helper:
      'Each responsible dept uploads their supporting attachment. Head QA approves every row. Once every document is approved, the record can go on to closure.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Forward to closure',
  },
  PENDING_CLOSURE: CLOSURE_START,
  PENDING_VERIFICATION: {
    title: 'Verification / Add',
    actor: 'Originating dept HOD',
    helper:
      'Capture the Action Taken and the Effective Document reference for the closure cover sheet.',
    // Round-4 G5 (=Round-3 R29): Documents Reissue toggle dropped.
    fields: ['verificationActionTaken', 'verificationEffectiveOn',
             'verificationOtherComments'],
    primary: 'approve',
    primaryLabel: 'Forward to Verification Review',
  },
  PENDING_VERIFICATION_REVIEW: {
    title: 'Verification / Review',
    actor: 'QA Reviewer',
    helper:
      'Review the dept HOD\'s verification narrative + attachment. Accept to forward to Head QA closure, or reject to send back for re-verification.',
    fields: ['verificationReviewComment', 'qrmRequired', 'qrmReference', 'qrmOutcome'],
    primary: 'approve',
    primaryLabel: 'Approve & forward to final closure',
    secondary: { kind: 'transition', target: 'PENDING_VERIFICATION', label: 'Send back for re-verification' },
  },
  PENDING_FINAL_CLOSURE: finalClosure('Close CAPA'),
};

const FREQ_OPTS = ['DAYS_30_60_90', 'MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL'];
const FREQ_LABELS = { DAYS_30_60_90: '30, 60 and 90 days after closure', MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', SEMI_ANNUAL: 'Every half year', ANNUAL: 'Yearly' };

// Pretty family labels for the grouped multi-select header.
const FAMILY_LABEL = {
  MAN: 'Man', MACHINE: 'Machine', MATERIAL: 'Material',
  METHOD: 'Method', MEASUREMENT: 'Measurement', ENVIRONMENT: 'Environment',
};

const FieldEditor = ({ name, form, setForm }) => {
  const set = (val) => setForm((p) => ({ ...p, [name]: val }));
  const v = form[name] ?? '';
  // Hooks must run unconditionally — the cache makes the no-op case free.
  const cats = useRootCauseCategories();

  switch (name) {
    case 'rootCause':
      return (
        <Grid item xs={12}>
          <RichTextField label="Root Cause Analysis" value={v} onChange={set} placeholder="Why this happened — root cause analysis." />
        </Grid>
      );
    case 'rootCauseCategoryCodes': {
      // Form carries CSV; convert to/from array for the select component.
      const picked = (v || '').split(',').map((s) => s.trim()).filter(Boolean);
      // Group by family for the rendered option list.
      const grouped = cats.reduce((acc, c) => {
        (acc[c.family] = acc[c.family] || []).push(c);
        return acc;
      }, {});
      return (
        <Grid item xs={12}>
          <TextField
            select SelectProps={{ multiple: true, value: picked }}
            fullWidth size="small"
            label="Root-cause categories (pick one or more)"
            value={picked}
            onChange={(e) => {
              const next = Array.isArray(e.target.value) ? e.target.value : [];
              set(next.join(','));
            }}
            helperText={cats.length === 0
              ? 'Loading catalogue…'
              : 'Pick one or more root-cause categories (6M: man, machine, material, method, measurement, environment).'}
          >
            {Object.keys(grouped).map((family) => [
              <MenuItem key={`h-${family}`} disabled sx={{ opacity: 0.7, fontWeight: 700 }}>
                {FAMILY_LABEL[family] || family}
              </MenuItem>,
              ...grouped[family].map((c) => (
                <MenuItem key={c.code} value={c.code} sx={{ pl: 3 }}>
                  {c.label}
                </MenuItem>
              )),
            ])}
          </TextField>
        </Grid>
      );
    }
    case 'correctiveAction':
      return (
        <Grid item xs={12}>
          <RichTextField label="Initial Remedial Action" value={v} onChange={set} placeholder="The corrective action being proposed by the HOD." />
        </Grid>
      );
    case 'preventiveAction':
      return (
        <Grid item xs={12}>
          <RichTextField label="Preventive Action" value={v} onChange={set} placeholder="What will be done to prevent recurrence." />
        </Grid>
      );
    case 'siteHeadRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Site Head Required"
          />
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
    case 'verificationActionTaken':
      return (
        <Grid item xs={12}>
          <RichTextField label="Action Taken / Documents Closed" value={v} onChange={set} />
        </Grid>
      );
    case 'verificationEffectiveOn':
      return (
        <Grid item xs={6}>
          <TextField label="Effective / Implemented On" type="date" fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     InputLabelProps={{ shrink: true }}
                     helperText="DD/MM/YYYY"
                     inputProps={{ autoComplete: 'off' }} />
        </Grid>
      );
    case 'verificationDocumentsReissue':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="Documents to be Reissued"
          />
        </Grid>
      );
    case 'verificationOtherComments':
      return (
        <Grid item xs={12}>
          <RichTextField label="Other Comments" value={v} onChange={set} />
        </Grid>
      );
    case 'verificationReviewComment':
      return (
        <Grid item xs={12}>
          <RichTextField label="QA Review of Verification" required
                         value={v} onChange={set}
                         placeholder="Was the verification adequate? Any gaps to address before closure?" />
        </Grid>
      );
    // Stage 15A (Batch-8) — QRM linkage at Verification Review.
    case 'qrmRequired':
      return (
        <Grid item xs={6}>
          <FormControlLabel
            control={<Switch checked={!!form[name]} onChange={(e) => set(e.target.checked)} />}
            label="QRM Required"
          />
        </Grid>
      );
    case 'qrmReference':
      return (
        <Grid item xs={6}>
          <TextField fullWidth size="small" label="QRM Reference"
                     value={v} onChange={(e) => set(e.target.value)}
                     placeholder="QRM-2026-042"
                     helperText="Free-text reference into the QRM register." />
        </Grid>
      );
    case 'qrmOutcome':
      return (
        <Grid item xs={12}>
          <TextField fullWidth multiline minRows={2} size="small"
                     label="QRM Outcome (optional)"
                     value={v} onChange={(e) => set(e.target.value)}
                     helperText="Short note on the QRM's conclusion — stays under the record for audit." />
        </Grid>
      );
    default:
      return null;
  }
};

const CapaStagePanel = ({ record, onUpdated }) => {
  const closingDays = useClosingDays('CAPA');
  const { user: currentUser } = useAuth();
  const status = record?.status;
  const live   = liveActions(record, STAGE_DESCRIPTORS[status]);
  const desc   = live.desc;

  const [form, setForm]       = useState({});
  const [comment, setComment] = useState('');
  const [saving, setSaving]   = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError]     = useState(null);
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  const [savingDraft, setSavingDraft] = useState(false);

  // Closure dialog state — Head QA picks frequency + count when closing.
  const [freq, setFreq]       = useState('DAYS_30_60_90');
  const [count, setCount]     = useState(3);

  const [deptComments, setDeptComments] = useState([]);
  const draftFields = useDraftFields('capa', record, status === 'DRAFT');

  useEffect(() => {
    if (!record || !desc) { setForm({}); setComment(''); return; }
    const BOOL_FIELDS = new Set(['siteHeadRequired', 'verificationDocumentsReissue']);
    const fresh = {};
    desc.fields.forEach((f) => {
      fresh[f] = record[f] ?? (BOOL_FIELDS.has(f) ? false : '');
    });
    setForm(status === 'DRAFT' ? draftForm(draftFields, record) : fresh);
    setComment('');
    setError(null);
  }, [record?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Round-M (2026-06-27) tester CC-Point-1 · follow-up:
  // Live-refresh the dept-comment list whenever QA invites / removes
  // a department in the embedded accordion. Extended coverage to
  // PENDING_QA_REVIEW as well so QA can invite depts from Phase 1.
  const refreshDeptComments = useCallback(() => {
    if (!record?.id) { setDeptComments([]); return; }
    if (status !== 'PENDING_QA_REVIEW' && status !== 'PENDING_DEPT_COMMENT') {
      setDeptComments([]); return;
    }
    listDeptCommentsApi('capa', record.id)
      .then(({ data }) => setDeptComments((data?.data || []).filter((r) => !r.voided)))   // voided requests no longer count
      .catch(() => setDeptComments([]));
  }, [record?.id, status]);
  useEffect(() => { refreshDeptComments(); }, [refreshDeptComments]);

  const isPostClosure = ['CLOSED', 'EFFECTIVENESS_PENDING',
                         'EFFECTIVENESS_REVIEW', 'EFFECTIVENESS_VERIFIED', 'EFFECTIVENESS_FAILED']
                         .includes(status);

  // Post-closure: render only the assessments accordion (no stage panel).
  if (isPostClosure) {
    return (
      <Paper variant="outlined" sx={{
          p: 2, mb: 2, borderLeft: '4px solid',
          borderLeftColor: status === 'EFFECTIVENESS_VERIFIED' ? 'success.main' : status === 'EFFECTIVENESS_FAILED' ? 'error.main' : 'info.main',
          borderRadius: 1.5, bgcolor: status === 'EFFECTIVENESS_VERIFIED' ? 'success.50' : 'background.paper',
        }}>
        <Stack direction="row" alignItems="baseline" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}>
          <Typography variant="subtitle1" fontWeight={700}>
            {status === 'CLOSED' ? 'Closed — Effectiveness Phase' :
             status === 'EFFECTIVENESS_VERIFIED' ? 'Effectiveness Verified' :
             status === 'EFFECTIVENESS_FAILED' ? 'Closed, Not Effective' :
             'Effectiveness Assessment'}
          </Typography>
          {record.assessmentFrequency && (
            <Chip size="small" label={FREQ_LABELS[record.assessmentFrequency] || record.assessmentFrequency} />
          )}
          {record.assessmentCount > 0 && (
            <Chip size="small" label={record.assessmentCount === 1 ? '1 check' : `${record.assessmentCount} checks`} />
          )}
          {record.assessmentSummaryStatus && (
            <Chip size="small"
                  color={record.assessmentSummaryStatus === 'COMPLETE' ? 'success' :
                         record.assessmentSummaryStatus === 'IN_PROGRESS' ? 'warning' : 'default'}
                  label={inWords(record.assessmentSummaryStatus)} />
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {status === 'EFFECTIVENESS_VERIFIED'
            ? 'QA accepted every effectiveness check. The CAPA is verified effective.'
            : status === 'EFFECTIVENESS_FAILED'
            ? 'A check found that this CAPA did not work. A follow-up CAPA takes over, so no more checks are needed here.'
            : 'The CAPA is closed. The responsible department fills in each check below from its due date on, and QA reviews it.'}
        </Typography>
        {record.tcdJustification && (
          <Box sx={{ mb: 1 }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary"
                        textTransform="uppercase" letterSpacing={0.4}>TCD Justification</Typography>
            <SafeHtml html={record.tcdJustification} />
          </Box>
        )}
        <QmsCapaAssessmentsSection capaId={record.id} rights={record.workflow} onUpdated={onUpdated} />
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
  const isLate = ageDays != null && closingDays != null && ageDays > closingDays;
  const extApproved = (record?.targetDateExtensionStatus || '').toUpperCase() === 'APPROVED';
  const showSlaWarning = isLate && !isPostClosure && !extApproved;

  // Special: PENDING_VERIFICATION_REVIEW → CLOSED is the Head QA's closure
  // moment where they ALSO pick the assessment frequency + count.
  const isClosingMoment = live.edited ? live.next === 'CLOSED'
                                      : status === 'PENDING_FINAL_CLOSURE';

  // Fields this stage must fill before it can forward (mirrors the
  // backend StageRequiredFields check).
  const FORWARD_REQUIRED = {
    PENDING_HOD: [['correctiveAction', 'Initial Remedial Action'], ['preventiveAction', 'Preventive Action'], ['rootCause', 'Root Cause Analysis']],
    PENDING_VERIFICATION: [['verificationActionTaken', 'Action Taken'], ['verificationEffectiveOn', 'Effective / Implemented On']],
    PENDING_VERIFICATION_REVIEW: [['verificationReviewComment', 'QA Review of Verification']],
  };
  const missingRequired = (FORWARD_REQUIRED[status] || [])
    .filter(([k]) => {
      const v = form[k] !== undefined ? form[k] : record?.[k];
      return v == null || (typeof v === 'string' && !stripHtmlForRequired(v));
    })
    .map(([, label]) => label)
    .concat(missingExtra(record, form));

  // Stages whose actions save the form; the others only move the record.
  const savesForm = status === 'DRAFT' || desc.fields.length > 0
                 || isClosingMoment || status === 'PENDING_HEAD_QA';
  const needsTcdReason = savesForm && !!record?.tcdReasonNeeded;
  const tcdReason = form.tcdJustification ?? record?.tcdJustification ?? '';

  const detour = requiredOptionalNext(record, form);

  const submit = async (action, moveTarget) => {
    if (!record) return;
    setError(null);
    if (status === 'DRAFT' && action === 'submit') {
      const problem = draftProblem(draftFields, form);
      if (problem) { setError(problem); return; }
    }
    if (needsTcdReason && !stripHtmlForRequired(tcdReason)) {
      setError(`Fill in TCD Justification: the target date (${formatDate(record.targetCompletionDate)}) is more than 30 days away.`);
      return;
    }
    if (action === 'approve' && missingRequired.length > 0) {
      setError(`Fill in ${missingRequired.join(', ')} before forwarding.`);
      return;
    }

    // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: at DRAFT
    // "Save Draft" is a lightweight persist (no remark, no transition)
    // and Submit-for-Review carries an audit-trail comment as usual.
    // saveDraft short-circuits the required-remark check.
    if (action !== 'saveDraft' && !stripHtmlForRequired(comment) && status !== 'DRAFT') {
      setError('A comment is required for this action — it is recorded on the audit trail.');
      return;
    }
    if (status === 'DRAFT' && action === 'submit' && !stripHtmlForRequired(comment)) {
      setError('Please enter a Remark / Justification for the audit trail before submitting.');
      return;
    }

    const flag = action === 'reject'    ? setRejecting
              : action === 'saveDraft'  ? setSavingDraft
                                        : setSaving;
    flag(true);
    try {
      // Round-M — persist Initiator-editable fields at DRAFT for both
      // Save Draft and Submit-for-Review so edits made after Send-Back
      // are never silently forwarded un-saved.
      if (status === 'DRAFT' && (action === 'submit' || action === 'saveDraft')) {
        await updateCapaApi(record.id, {
          ...draftPayload(draftFields, form, record),
          ...(needsTcdReason && { tcdJustification: tcdReason }),
        });
      }

      // Step 1 — persist field updates if any. For the closing moment we
      // also stamp assessment_frequency + assessment_count so the engine
      // seeds the assessment cycles when close fires.
      if (status !== 'DRAFT' &&
          (desc.fields.length > 0 || isClosingMoment || status === 'PENDING_HEAD_QA')) {
        const payload = {
          title:    record.title,
          priority: record.priority,
          ...form,
          ...(needsTcdReason && { tcdJustification: tcdReason }),
        };
        if (isClosingMoment && (action === 'approve' || action === 'close')) {
          payload.assessmentFrequency = freq;
          payload.assessmentCount = freq === 'DAYS_30_60_90' ? 3 : Number(count) || 0;
        }
        // Round-4 G5: at Head QA the workflow Remark IS the Approval Comment.
        if (status === 'PENDING_HEAD_QA' && (action === 'approve' || action === 'close')) {
          payload.approvalComments = comment.trim();
        }
        await updateCapaApi(record.id, payload);
      }

      switch (action) {
        // Round-M (2026-06-27) — DRAFT actions.
        case 'submit':
          await submitCapaApi(record.id, comment.trim());
          break;
        case 'saveDraft':
          // Field payload already persisted above; nothing else to do.
          break;
        case 'approve':
          // Closing moment: PENDING_VERIFICATION_REVIEW → CLOSED uses the
          // close endpoint so the engine seeds the assessment lifecycle.
          if (isClosingMoment) {
            await closeCapaApi(record.id, comment.trim());
          } else {
            await approveCapaApi(record.id, comment.trim());
          }
          break;
        case 'close':
          await closeCapaApi(record.id, comment.trim());
          break;
        case 'reject':
          await rejectCapaApi(record.id, comment.trim());
          break;
        case 'resend':
          await transitionCapaApi(record.id, {
            targetStatus: 'DRAFT',
            comment: comment.trim(),
          });
          break;
        case 'moveTo':
          await transitionCapaApi(record.id, { targetStatus: moveTarget, comment: comment.trim() });
          break;
        case 'transition':
          await transitionCapaApi(record.id, {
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

  // ── Round-4 L6 linear-flow ──────────────────────────────────────
  const CAPA_STAGES = liveStages([
    { key: 'DRAFT',                       title: 'Initiation' },
    // Round-L: peer-review gate between Initiation and HOD.
    { key: 'PENDING_REVIEW',              title: 'Peer Review' },
    { key: 'PENDING_HOD',                 title: 'HOD Assessment' },
    { key: 'PENDING_QA_REVIEW',           title: 'QA Evaluation' },
    { key: 'PENDING_DEPT_COMMENT',        title: 'Department-Wise Comments',
      optional: true, skipReason: deptComments.length === 0 ? 'No departments invited' : null },
    { key: 'PENDING_SITE_HEAD',           title: 'Site Head',
      optional: true, skipReason: record?.siteHeadRequired === false ? 'Site Head Req. = No' : null },
    { key: 'PENDING_HEAD_QA',             title: 'Approval by Head QA' },
    { key: 'PENDING_ATTACHMENTS',         title: 'Department Attachments',
      optional: true, skipReason: !deptComments.some((c) => c.actionRequired) ? 'No dept flagged Action Required' : null },
    { key: 'PENDING_CLOSURE', title: CLOSURE_START.title },
    { key: 'PENDING_VERIFICATION',        title: 'Verification (Add)' },
    { key: 'PENDING_VERIFICATION_REVIEW', title: 'Verification Review' },
    { key: 'PENDING_FINAL_CLOSURE', title: 'Final Closure' },
    { key: 'CLOSED',                      title: 'Closed' },
  ], record);
  const capaCurrentIdx = CAPA_STAGES.findIndex((s) => s.key === status);
  const capaStageState = (stage, idx) => {
    if (stage.optional && stage.skipReason && idx < capaCurrentIdx && !leftStage(record, stage.key)) return 'skipped';
    if (idx === capaCurrentIdx) return stage.key === 'CLOSED' ? 'terminal' : 'current';
    return idx < capaCurrentIdx ? 'past' : 'future';
  };
  const capaStageActor = (stage) => {
    if (stage.key === 'DRAFT') return { actor: record?.raisedByName || record?.createdBy, when: record?.createdAt };
    if (stage.key === 'CLOSED') return { actor: record?.approvedByName, when: record?.closedDate || record?.approvedAt };
    return flowFindStageActor(record?.statusHistory, [stage.key]);
  };
  // Read-only body for a completed stage: the fields that stage captured.
  // The signed Remark / Justification for the stage is rendered separately
  // below each card, so a stage without its own fields shows only that.
  return (
    <Box sx={{ mb: 2 }}>
      <Stack direction="row" alignItems="baseline" spacing={1} flexWrap="wrap" sx={{ mb: 1.5 }}>
        <Typography variant="subtitle1" fontWeight={700}>Workflow Progress</Typography>
        {record?.parentRecordType && record?.parentRecordNumber && (
          <Chip size="small" color="secondary"
                label={`From ${record.parentRecordType.replace('_', ' ')} ${record.parentRecordNumber}`} />
        )}
      </Stack>

      {CAPA_STAGES.map((stage, idx) => {
        const state = capaStageState(stage, idx);
        if (state === 'future') return null;
        const stamp = capaStageActor(stage) || {};
        return (
          <StageSection key={stage.key}
            title={stage.title} state={state}
            actor={stamp.actor} when={stamp.when}
            skippedReason={state === 'skipped' ? stage.skipReason : null}
          >
            {state === 'current' ? (
              <Typography variant="body2" color="text.secondary">{desc.helper}</Typography>
            ) : state === 'skipped' ? null : (
              <PastStage moduleKey="capa" stage={stage} record={record} currentUser={currentUser} />
            )}
          </StageSection>
        );
      })}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {showSlaWarning && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          This CAPA is <strong>{ageDays} days old</strong>; the limit is {closingDays} days.
          Closure is blocked until a target-date extension is approved. {EXTENSION_APPROVERS_NOTE}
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

      {/* PENDING_ATTACHMENTS stage — render the dept-attachment accordion
          inline so QA can invite, dept can upload, and Head QA can decide
          all in one place. */}
      {status === 'PENDING_ATTACHMENTS' && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentAttachmentsSection
            commonSlug="capa"
            rights={record.workflow}
            recordId={record.id}
            currentUser={currentUser}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) tester CC-Point-1 · follow-up: dept-comments
          accordion mounted inline at QA + Dept-Comment stages. Was hidden
          from the drawer for all 5 linear-flow modules, so CAPA / Dev /
          Inc / MC had no way to invite departments. Restoring here with
          the live-refresh onChange hook so the QA panel updates the
          moment a dept is invited or removed. */}
      {(status === 'PENDING_QA_REVIEW' || status === 'PENDING_DEPT_COMMENT')
        && record?.id && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentCommentsSection
            rights={record.workflow}
            commonSlug="capa"
            recordId={record.id}
            currentUser={currentUser}
            recordTargetDate={record?.targetCompletionDate}
            onChange={refreshDeptComments}
            frozen={status !== 'PENDING_QA_REVIEW'}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: Initiator-
          editable fields at DRAFT. At Peer Review the past Initiation
          section already renders these read-only, so we skip there. */}
      {status === 'DRAFT' && (
        <Box sx={{ mb: 2 }}>
          <InitiatorSubmissionView
            record={record}
            commonSlug="capa"
            editable={live.canEdit}
            form={form}
            setForm={setForm}
            isResend={(record?.resendCount ?? 0) > 0}
            editableFields={draftFields}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) — skip at DRAFT since InitiatorSubmissionView
          already renders the editable Initiator fields above. */}
      {live.readOnly && status !== 'DRAFT' && <Box sx={{ mb: 2 }}><StageFields moduleKey="capa" stageKey={status} record={record} /></Box>}
      {!live.readOnly && <ExtraRequiredNote record={record} form={form} />}
      {!live.readOnly && status !== 'DRAFT' && desc.fields.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {desc.fields.map((f) => (
            <FieldEditor key={f} name={f} form={form} setForm={setForm} />
          ))}
        </Grid>
      )}

      {needsTcdReason && !live.readOnly ? (
        <Box sx={{ mb: 2 }}>
          <RichTextField
            label="TCD Justification" required
            value={tcdReason}
            onChange={(val) => setForm((p) => ({ ...p, tcdJustification: val }))}
            placeholder={`Why the target completion date (${formatDate(record.targetCompletionDate)}) is more than 30 days away.`} />
        </Box>
      ) : null}

      {/* Closure moment — Head QA picks the effectiveness assessment schedule. */}
      {isClosingMoment && !live.readOnly && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid item xs={12}>
            <Alert severity="info">
              This closes the CAPA. Choose when its effectiveness is checked, counted from today.
            </Alert>
          </Grid>
          <Grid item xs={6}>
            <TextField label="Assessment Frequency" select fullWidth value={freq}
                       onChange={(e) => setFreq(e.target.value)}>
              {FREQ_OPTS.map((c) => (
                <MenuItem key={c} value={c}>{FREQ_LABELS[c]}</MenuItem>
              ))}
            </TextField>
          </Grid>
          {freq !== 'DAYS_30_60_90' && <Grid item xs={6}>
            <TextField label="Assessment Count" type="number" fullWidth value={count}
                       onChange={(e) => setCount(e.target.value)}
                       inputProps={{ min: 0, max: 24, autoComplete: 'off' }}
                       helperText="0 = no effectiveness check; record stays at CLOSED" />
          </Grid>}
        </Grid>
      )}

      {/* Round-4 G5 (=Round-3 R26): at Head QA the field IS the Approval Comment. */}
      {!live.readOnly && <Box sx={{ mb: 1.5 }}>
        <RichTextField
          label={status === 'PENDING_HEAD_QA' ? 'Approval Comment' : 'Remark / Justification'} required
          value={comment} onChange={setComment}
          placeholder={status === 'PENDING_HEAD_QA'
            ? 'Final approval narrative — captured as the record\'s Approval Comment and on the audit trail.'
            : 'Recorded on the audit trail as the actor\'s remark for this transition.'} />
      </Box>}

      <StickyActionBar
        helperText={blockForward
          ? `${deptPending} department comment(s) still pending — forward is blocked.`
          : live.readOnly ? READ_ONLY_NOTE : null}
      >
        {/* Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6: Save
            Draft button at DRAFT so Initiator edits persist without
            forwarding. */}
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
              startIcon={isClosingMoment ? <SaveIcon /> : <ForwardIcon />}
              color={isClosingMoment ? 'success' : 'primary'}
              // Round-M — dispatch to the descriptor's primary action so
              // DRAFT calls 'submit' (submitCapaApi) and other stages
              // keep calling 'approve'.
              onClick={() => submit(desc.primary || 'approve')}
              disabled={saving || savingDraft || rejecting || !stripHtmlForRequired(comment) || blockForward}
            >
              {saving ? 'Saving…' : (isClosingMoment ? 'Approve & Close CAPA' : (detour?.label || desc.primaryLabel))}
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

        <SendBackButton record={record} moduleKey="capa" disabled={saving || rejecting}
          onSubmit={async (targetStatus, reason) => {
            await transitionCapaApi(record.id, { targetStatus, comment: reason });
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

        {live.canReject && (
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

export default CapaStagePanel;
