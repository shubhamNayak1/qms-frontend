import React, { useState, useEffect, useCallback } from 'react';
import {
  Typography, Grid, TextField, MenuItem, Stack, Button,
  Alert, FormControlLabel, Switch, Tooltip, Chip, Box,
} from '@mui/material';
import {
  Save as SaveIcon, ArrowForward as ForwardIcon, Cancel as RejectIcon,
} from '@mui/icons-material';
import {
  updateComplaintApi, approveComplaintApi, rejectComplaintApi, submitComplaintApi,
  closeComplaintApi, transitionComplaintApi,
} from '../../api/qmsApi';
import { listDeptCommentsApi } from '../../api/qmsCommonApi';
import QmsDepartmentCommentsSection from './QmsDepartmentCommentsSection';
import {
  StageSection, StickyActionBar, findStageActor as flowFindStageActor,
  InitiatorSubmissionView, SendBackButton,
} from './LinearFlow';
import { formatDate, stripHtmlForRequired } from '../../utils/helpers';
import RichTextField from '../../components/RichTextField';
import { READ_ONLY_NOTE, liveActions, liveStages, missingExtra, sendBackTargets, coveredBySendBack } from './liveWorkflow';
import ExtraRequiredNote from './ExtraRequiredNote';
import SafeHtml from '../../components/SafeHtml';
import { EXTENSION_APPROVERS_NOTE } from './qmsConstants';

/**
 * MarketComplaintStagePanel — stage-aware editable form for Market Complaint.
 *
 * The MC workflow per Kedar-sir spec:
 *   DRAFT
 *     → PENDING_HOD          (HOD adds review comment only — no dept routing)
 *     → PENDING_INVESTIGATION (QA Reviewer's hub)
 *         ↔ PENDING_DEPT_COMMENT (QA invites depts; loops back when complete)
 *     → PENDING_HEAD_QA       (Head QA verifies)
 *     → CLOSED                (Head QA closes; gated by 45-day SLA on backend)
 *
 * The PENDING_INVESTIGATION step has TWO primary actions:
 *   • "Invite Departments" → PENDING_DEPT_COMMENT (use the dept-comments
 *     accordion to add the actual depts before clicking forward)
 *   • "Forward to Head QA" → PENDING_HEAD_QA (canonical advance)
 *
 * The PENDING_DEPT_COMMENT step shows progress (X/Y completed) and disables
 * the "Back to Investigation" forward button until every dept has filled.
 */

const STAGE_DESCRIPTORS = {
  // Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6.
  DRAFT: {
    title: 'Initiation',
    actor: 'Initiator',
    helper: 'Review what you captured below. When ready, click Submit for Review to forward the complaint to a peer reviewer.',
    fields: ['title','priority','customerName','productName','batchNumber','description'],
    requiredFields: ['title'],
    primary: 'submit',
    primaryLabel: 'Submit for Review',
  },
  // Round-L (2026-06-26): peer-review gate (see CAPA notes). For MC the
  // Initiator role is "Employee" — the dept Reviewer was previously the
  // one who submitted DRAFT → PENDING_HOD; now they get a dedicated
  // stage between DRAFT and PENDING_HOD, matching the other 4 modules.
  PENDING_REVIEW: {
    title: 'Peer Review',
    actor: 'Department Reviewer',
    helper: 'Verify the complaint details captured by the Employee below. Forward to HOD when correct, or send back for edits.',
    fields: [],
    requiredFields: [],
    primary: 'approve',
    primaryLabel: 'Submit to HOD',
    secondary: { kind: 'transition', target: 'DRAFT', label: 'Send back to Initiator' },
  },
  PENDING_HOD: {
    title: 'HOD Assessment',
    actor: 'Head of Department (complainant\'s dept)',
    helper: 'Review the complaint details and attachments. Add a review comment, then approve to forward to QA Investigation.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Review & forward to QA Investigation',
  },
  PENDING_INVESTIGATION: {
    title: 'QA Investigation',
    actor: 'QA Reviewer',
    helper:
      'Carry out the impact assessment + detailed investigation. Decide whether a CAPA is required and, if so, link it. Use the Department-Wise Comments accordion below to invite cross-functional comments — once every requested dept has filled their row, this record loops back here for your forward.',
    fields: [
      'impactAssessment',
      'investigationFindings',
      'capaRequired',
      'capaReference',
    ],
    primary: 'approve',
    primaryLabel: 'Forward to Head QA',
    // Secondary action — invite departments. Routes to PENDING_DEPT_COMMENT.
    secondary: { kind: 'transition', target: 'PENDING_DEPT_COMMENT', label: 'Invite Departments for Comment' },
  },
  PENDING_DEPT_COMMENT: {
    title: 'Department-Wise Comments',
    actor: 'HOD of each invited department',
    helper:
      'Each invited department\'s HOD fills their feedback in the Department-Wise Comments accordion below. When every row is COMPLETED, the QA Reviewer clicks "Back to QA Investigation" to resume.',
    fields: [],
    primary: 'approve',
    primaryLabel: 'Back to QA Investigation',
    secondary: null,
  },
  PENDING_HEAD_QA: {
    title: 'Head QA Verification',
    actor: 'Head of QA',
    helper:
      'Verify the QA investigation findings and the customer feedback (if any). Print the complaint dossier for the customer if needed. Closure must happen within 45 days from creation; if you\'re past that window, an approved target-date extension is required.',
    fields: ['customerResponse', 'customerSatisfied', 'resolutionDetails'],
    primary: 'close',
    primaryLabel: 'Close Market Complaint',
    secondary: { kind: 'transition', target: 'PENDING_INVESTIGATION', label: 'Send back to QA' },
  },
};

// ── Field renderer ─────────────────────────────────────────────────
const FieldEditor = ({ name, form, setForm }) => {
  const set = (val) => setForm((p) => ({ ...p, [name]: val }));
  const v = form[name] ?? '';

  switch (name) {
    case 'impactAssessment':
      return (
        <Grid item xs={12}>
          <RichTextField label="Impact Assessment" value={v} onChange={set} placeholder="What's the impact of this complaint? Affected batches, regulatory exposure, customer impact, etc." />
        </Grid>
      );
    case 'investigationFindings':
      return (
        <Grid item xs={12}>
          <RichTextField label="Investigation Findings" value={v} onChange={set} placeholder="Root cause, evidence, lab results, observations…" />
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
    case 'capaReference':
      return form.capaRequired ? (
        <Grid item xs={6}>
          <TextField label="Linked CAPA #" fullWidth value={v}
                     onChange={(e) => set(e.target.value)}
                     placeholder="e.g. CAPA-202504-0007"
                     helperText="Tie this complaint to its corrective-action record."
                     inputProps={{ autoComplete: 'off' }} />
        </Grid>
      ) : null;
    case 'customerResponse':
      return (
        <Grid item xs={12}>
          <RichTextField label="Customer Response / Feedback" value={v} onChange={set} placeholder="Pasted from the printed dossier the customer signed off on." />
        </Grid>
      );
    case 'customerSatisfied':
      return (
        <Grid item xs={6}>
          <TextField label="Customer Satisfied?" select fullWidth value={v === '' ? '' : (v ? 'YES' : 'NO')}
                     onChange={(e) => set(e.target.value === 'YES')}>
            <MenuItem value=""><em>—</em></MenuItem>
            <MenuItem value="YES">Yes</MenuItem>
            <MenuItem value="NO">No</MenuItem>
          </TextField>
        </Grid>
      );
    case 'resolutionDetails':
      return (
        <Grid item xs={12}>
          <RichTextField label="Resolution Details" value={v} onChange={set} placeholder="Final resolution narrative recorded on the printed cover sheet." />
        </Grid>
      );
    default:
      return null;
  }
};

// ──────────────────────────────────────────────────────────────────
const MarketComplaintStagePanel = ({ record, onUpdated }) => {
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

  // Department-comment progress — pulled while at PENDING_DEPT_COMMENT so we
  // can block "Back to QA Investigation" until every requested dept has filled.
  const [deptComments, setDeptComments] = useState([]);

  useEffect(() => {
    if (!record || !desc) { setForm({}); setComment(''); return; }
    const BOOL_FIELDS = new Set(['capaRequired', 'customerSatisfied']);
    const fresh = {};
    desc.fields.forEach((f) => {
      fresh[f] = record[f] ?? (BOOL_FIELDS.has(f) ? false : '');
    });
    setForm(fresh);
    setComment('');
    setError(null);
  }, [record?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Round-M (2026-06-27) follow-up: live-refresh + broaden fetch to
  // PENDING_INVESTIGATION so QA sees fresh invites on the investigation
  // hub without reopening the record.
  const refreshDeptComments = useCallback(() => {
    if (!record?.id) { setDeptComments([]); return; }
    if (status !== 'PENDING_INVESTIGATION' && status !== 'PENDING_DEPT_COMMENT') {
      setDeptComments([]); return;
    }
    listDeptCommentsApi('market-complaint', record.id)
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

  // 45-day SLA banner — purely informational. Backend enforces close.
  const ageDays = record?.createdAt
    ? Math.floor((Date.now() - new Date(record.createdAt).getTime()) / (24 * 3600 * 1000))
    : null;
  const isLate = ageDays != null && ageDays > 45;
  const extApproved = (record?.targetDateExtensionStatus || '').toUpperCase() === 'APPROVED';
  const showSlaWarning = isLate && status !== 'CLOSED' && status !== 'CANCELLED' && !extApproved;

  // Fields this stage must fill before it can forward (mirrors the
  // backend StageRequiredFields check).
  const FORWARD_REQUIRED = {
    PENDING_INVESTIGATION: [['impactAssessment', 'Impact Assessment'], ['investigationFindings', 'Investigation Findings']],
    PENDING_HEAD_QA: [['customerResponse', 'Customer Response'], ['resolutionDetails', 'Resolution Details']],
  };
  const missingRequired = (FORWARD_REQUIRED[status] || [])
    .filter(([k]) => {
      const v = form[k] !== undefined ? form[k] : record?.[k];
      return v == null || (typeof v === 'string' && !stripHtmlForRequired(v));
    })
    .map(([, label]) => label)
    .concat(missingExtra(record, form));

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
              : action === 'saveDraft'  ? setSavingDraft
                                        : setSaving;
    flag(true);
    try {
      if (status === 'DRAFT' && (action === 'submit' || action === 'saveDraft')) {
        await updateComplaintApi(record.id, {
          title:                form.title                ?? record.title,
          priority:             form.priority             ?? record.priority,
          customerName:         form.customerName         ?? '',
          productName:          form.productName          ?? '',
          batchNumber:          form.batchNumber          ?? '',
          description:          form.description          ?? '',
        });
      }
      // Step 1 — persist field updates if any (non-DRAFT stages only).
      if (status !== 'DRAFT' && (desc.fields.length > 0 || status === 'PENDING_HEAD_QA')) {
        const payload = {
          title:    record.title,
          priority: record.priority,
          ...form,
        };
        // Round-4 G5: at Head QA the workflow Remark also fills approvalComments.
        if (status === 'PENDING_HEAD_QA' && (action === 'approve' || action === 'close')) {
          payload.approvalComments = comment.trim();
        }
        await updateComplaintApi(record.id, payload);
      }

      // Step 2 — workflow transition.
      switch (action) {
        // Round-M — DRAFT actions.
        case 'submit':
          await submitComplaintApi(record.id, comment.trim());
          break;
        case 'saveDraft':
          break;
        case 'approve':
          await approveComplaintApi(record.id, comment.trim());
          break;
        case 'close':
          await closeComplaintApi(record.id, comment.trim());
          break;
        case 'reject':
          await rejectComplaintApi(record.id, comment.trim());
          break;
        case 'resend':
          // PENDING_HOD → DRAFT (Resend to Initiator). Distinct from REJECTED.
          await transitionComplaintApi(record.id, {
            targetStatus: 'DRAFT',
            comment: comment.trim(),
          });
          break;
        case 'moveTo':
          await transitionComplaintApi(record.id, { targetStatus: moveTarget, comment: comment.trim() });
          break;
        case 'transition':
          await transitionComplaintApi(record.id, {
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

  // ── Round-4 L3 linear-flow ──────────────────────────────────────
  // Walk canonical MC stages. Show past stages with actor stamp; render
  // editable form for current; hide future stages entirely.
  const MC_STAGES = liveStages([
    { key: 'DRAFT',                 title: 'Initiation' },
    // Round-L: peer-review gate.
    { key: 'PENDING_REVIEW',        title: 'Peer Review' },
    { key: 'PENDING_HOD',           title: 'HOD Assessment' },
    { key: 'PENDING_INVESTIGATION', title: 'QA Investigation' },
    { key: 'PENDING_DEPT_COMMENT',  title: 'Department-Wise Comments',
      optional: true,
      skipReason: deptComments.length === 0 ? 'No departments invited' : null },
    { key: 'PENDING_HEAD_QA',       title: 'Approval by Head QA' },
    { key: 'CLOSED',                title: 'Closed' },
  ], record);
  const mcCurrentIdx = MC_STAGES.findIndex((s) => s.key === status);
  const stageState = (stage, idx) => {
    if (stage.optional && stage.skipReason && idx < mcCurrentIdx) return 'skipped';
    if (idx === mcCurrentIdx) return stage.key === 'CLOSED' ? 'terminal' : 'current';
    return idx < mcCurrentIdx ? 'past' : 'future';
  };
  const stageActor = (stage) => {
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

  const renderRoBody = (key) => {
    switch (key) {
      case 'DRAFT': return (
        <Grid container spacing={1}>
          {record.customerName && <Grid item xs={6}><Typography variant="body2"><strong>Customer:</strong> {record.customerName}</Typography></Grid>}
          {record.productName && <Grid item xs={6}><Typography variant="body2"><strong>Product:</strong> {record.productName}</Typography></Grid>}
          {record.batchNumber && <Grid item xs={6}><Typography variant="body2"><strong>Batch:</strong> {record.batchNumber}</Typography></Grid>}
          {record.complaintCategory && <Grid item xs={6}><Typography variant="body2"><strong>Category:</strong> {record.complaintCategory}</Typography></Grid>}
          {record.receivedDate && <Grid item xs={6}><Typography variant="body2"><strong>Received:</strong> {formatDate(record.receivedDate)}</Typography></Grid>}
          <Grid item xs={12}>{roHtml('Complaint Description', record.description)}</Grid>
        </Grid>
      );
      case 'PENDING_HOD': return null;
      case 'PENDING_INVESTIGATION': return <>{roHtml('Impact Assessment', record.impactAssessment)}{roHtml('Investigation Findings', record.investigationFindings)}</>;
      case 'PENDING_DEPT_COMMENT': return (
        <Stack spacing={0.5}>
          {deptComments.map((c) => (
            <Box key={c.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" fontWeight={600}>{c.departmentName}:</Typography>
              <Typography variant="body2">{c.comment || <em>(pending)</em>}</Typography>
              <Chip size="small" label={c.status} color={c.status === 'COMPLETED' ? 'success' : 'warning'} />
            </Box>
          ))}
        </Stack>
      );
      case 'PENDING_HEAD_QA': return <>{roHtml('Customer Response', record.customerResponse)}{roHtml('Resolution Details', record.resolutionDetails)}</>;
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
        Workflow Progress
      </Typography>

      {MC_STAGES.map((stage, idx) => {
        const state = stageState(stage, idx);
        if (state === 'future') return null;
        const stamp = stageActor(stage) || {};
        return (
          <StageSection key={stage.key}
            title={stage.title}
            state={state}
            actor={stamp.actor}
            when={stamp.when}
            skippedReason={state === 'skipped' ? stage.skipReason : null}
          >
            {state === 'current' ? (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{desc.helper}</Typography>
                {/* editable form body — inlined below in original layout */}
              </>
            ) : state === 'skipped' ? null : (
              <>
                {renderRoBody(stage.key)}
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
          This complaint is <strong>{ageDays} days old</strong> — past the 45-day SLA.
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
                · Each invited dept HOD must fill their row before this can be sent back to QA Investigation.
              </Typography>
            )}
          </Stack>
        </Alert>
      )}

      {/* Round-M (2026-06-27) follow-up: inline dept-comments accordion
          at QA Investigation + Dept-Comment stages with live-refresh. */}
      {(status === 'PENDING_INVESTIGATION' || status === 'PENDING_DEPT_COMMENT')
        && record?.id && (
        <Box sx={{ mb: 2 }}>
          <QmsDepartmentCommentsSection
            rights={record.workflow}
            commonSlug="market-complaint"
            recordId={record.id}
            recordTargetDate={record?.targetCompletionDate}
            onChange={refreshDeptComments}
            frozen={status !== 'PENDING_INVESTIGATION'}
          />
        </Box>
      )}

      {/* Round-M (2026-06-27) tester CC-Point-1 · Issues 5+6. MC has no
          line items, so disable that block in the shared view. */}
      {status === 'DRAFT' && (
        <Box sx={{ mb: 2 }}>
          <InitiatorSubmissionView
            record={record}
            commonSlug="market-complaint"
            showLineItems={false}
            editable={live.canEdit}
            form={form}
            setForm={setForm}
            isResend={(record?.resendCount ?? 0) > 0}
            editableFields={[
              { key: 'title',                label: 'Title',              type: 'text',     xs: 12, required: true },
              { key: 'priority',             label: 'Priority',           type: 'select',   xs: 6,
                options: ['LOW','MEDIUM','HIGH','CRITICAL'] },
              { key: 'customerName',         label: 'Customer Name',      type: 'text',     xs: 6 },
              { key: 'productName',          label: 'Product / Material', type: 'text',     xs: 6 },
              { key: 'batchNumber',          label: 'Batch No.',          type: 'text',     xs: 6 },
              { key: 'description',          label: 'Complaint Description', type: 'richtext', xs: 12 },
            ]}
          />
        </Box>
      )}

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
              {saving ? 'Saving…' : desc.primaryLabel}
            </Button>
          </span>
        </Tooltip>
        )}

        {live.extras.map((m) => (
          <Button key={m.to} variant="outlined" onClick={() => submit('moveTo', m.to)}
                  disabled={saving || rejecting || !stripHtmlForRequired(comment)}>
            {m.label}
          </Button>
        ))}

        {desc.secondary && !coveredBySendBack(record, desc.secondary.target) && (
          <Button variant="outlined" onClick={() => submit('transition')}
                  disabled={saving || rejecting || !stripHtmlForRequired(comment)}>
            {desc.secondary.label}
          </Button>
        )}

        <SendBackButton record={record} moduleKey="marketComplaint" disabled={saving || rejecting}
          onSubmit={async (targetStatus, reason) => {
            await transitionComplaintApi(record.id, { targetStatus, comment: reason });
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

export default MarketComplaintStagePanel;
