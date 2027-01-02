import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  // Round-5 J1: switched from a side Drawer to a centred Dialog so the
  // record opens like the Create-Draft dialog. Component name kept as
  // RecordDetailDrawer to avoid touching every call site.
  Dialog,
  Box, Typography, Chip, Divider, IconButton, Tooltip,
  CircularProgress, Alert, Button, Stack, Paper, Grid,
  Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import {
  Close as CloseIcon,
  Refresh as RefreshIcon,
  Warning as WarnIcon,
  ExpandMore as ExpandMoreIcon,
  PictureAsPdf as PictureAsPdfIcon, Block as CancelIcon,
} from '@mui/icons-material';
import {
  getCapaByIdApi, submitCapaApi, approveCapaApi, rejectCapaApi,
  closeCapaApi, cancelCapaApi, reopenCapaApi, transitionCapaApi,
  getDeviationByIdApi, submitDeviationApi, approveDeviationApi, rejectDeviationApi,
  closeDeviationApi, cancelDeviationApi, reopenDeviationApi, transitionDeviationApi,
  getIncidentByIdApi, submitIncidentApi, approveIncidentApi, rejectIncidentApi,
  closeIncidentApi, cancelIncidentApi, reopenIncidentApi, transitionIncidentApi,
  getComplaintByIdApi, submitComplaintApi, approveComplaintApi, rejectComplaintApi,
  closeComplaintApi, cancelComplaintApi, reopenComplaintApi, transitionComplaintApi,
  getChangeControlByIdApi, submitChangeControlApi, approveChangeControlApi, rejectChangeControlApi,
  closeChangeControlApi, cancelChangeControlApi, reopenChangeControlApi, transitionChangeControlApi,
  downloadRecordReportPdfApi, canRaiseCapaFrom,
} from '../../api/qmsApi';
import { getRecordWorkflowApi } from '../../api/qmsCommonApi';
import {
  STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS,
  BRANCH_TRANSITIONS, getPrimaryForward, ACTION_LABELS,
  MODULE_META,
  takesNoMoreFiles,
} from './qmsConstants';
import WorkflowActionDialog from './WorkflowActionDialog';
import RaiseCapaDialog from './RaiseCapaDialog';
import RecordDuties from './RecordDuties';
import useResponsiveDialog from '../../hooks/useResponsiveDialog';
import WorkflowStageStepper from './WorkflowStageStepper';
import { canOn, liveActions } from './liveWorkflow';
import { FinishedRecord, ReturnReason } from './StageRecord';
import ChangeControlStagePanel from './ChangeControlStagePanel';
import MarketComplaintStagePanel from './MarketComplaintStagePanel';
import DeviationStagePanel from './DeviationStagePanel';
import IncidentStagePanel from './IncidentStagePanel';
import CapaStagePanel from './CapaStagePanel';
import QmsLineItemsSection from './QmsLineItemsSection';
import StageAttachments from './StageAttachments';
import RecordDocuments from './RecordDocuments';
import RecordSignatures from './RecordSignatures';
import SafeHtml from '../../components/SafeHtml';
import QmsDepartmentCommentsSection from './QmsDepartmentCommentsSection';
import TargetDateExtensionPanel from './TargetDateExtensionPanel';
import InvestigationSection from './InvestigationSection';
import { getRecordChangeLogApi } from '../../api/auditApi';
import { useAuth } from '../../store/AuthContext';
import { formatDate, formatDateTime } from '../../utils/helpers';
import { RootCauseNames } from './rootCauses';

// ── API map per module ────────────────────────────────────────────────────────
const MODULE_APIS = {
  capa:           { getById: getCapaByIdApi,           submit: submitCapaApi,           approve: approveCapaApi,           reject: rejectCapaApi,           close: closeCapaApi,           cancel: cancelCapaApi,           reopen: reopenCapaApi,           transition: transitionCapaApi           },
  deviation:      { getById: getDeviationByIdApi,      submit: submitDeviationApi,      approve: approveDeviationApi,      reject: rejectDeviationApi,      close: closeDeviationApi,      cancel: cancelDeviationApi,      reopen: reopenDeviationApi,      transition: transitionDeviationApi      },
  incident:       { getById: getIncidentByIdApi,       submit: submitIncidentApi,       approve: approveIncidentApi,       reject: rejectIncidentApi,       close: closeIncidentApi,       cancel: cancelIncidentApi,       reopen: reopenIncidentApi,       transition: transitionIncidentApi       },
  marketComplaint:{ getById: getComplaintByIdApi,      submit: submitComplaintApi,      approve: approveComplaintApi,      reject: rejectComplaintApi,      close: closeComplaintApi,      cancel: cancelComplaintApi,      reopen: reopenComplaintApi,      transition: transitionComplaintApi      },
  changeControl:  { getById: getChangeControlByIdApi,  submit: submitChangeControlApi,  approve: approveChangeControlApi,  reject: rejectChangeControlApi,  close: closeChangeControlApi,  cancel: cancelChangeControlApi,  reopen: reopenChangeControlApi,  transition: transitionChangeControlApi  },
};

// ── Small helpers ─────────────────────────────────────────────────────────────
const StatusChip = ({ status }) => (
  <Chip
    label={STATUS_LABELS[status] || status?.replace(/_/g, ' ')}
    size="small"
    color={STATUS_COLORS[status] || 'default'}
  />
);

// Round-5 H2: PriorityChip retired from the drawer header. Replaced with
// a Risk Level chip that only renders after QA has set category.
// eslint-disable-next-line no-unused-vars
const _PriorityChip_legacy = ({ priority }) => (
  <Chip label={priority} size="small" color={PRIORITY_COLORS[priority] || 'default'} variant="outlined" />
);

// Values that look like Quill output (contain any HTML tag) are
// rendered through SafeHtml so stored rich-text displays with its
// formatting instead of leaking <p><strong>…</strong></p> into the
// read-out. Plain strings keep the original Typography path.
const looksLikeHtml = (v) => typeof v === 'string' && /<\/?[a-z][^>]*>/i.test(v);

const Field = ({ label, value, children }) => (
  <Box sx={{ mb: 1.5 }}>
    <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.4} display="block">
      {label}
    </Typography>
    {children ? children : looksLikeHtml(value) ? (
      <SafeHtml html={value} />
    ) : (
      <Typography variant="body2" color={value ? 'text.primary' : 'text.disabled'}>
        {value || '—'}
      </Typography>
    )}
  </Box>
);

// ── Module-specific extra fields ──────────────────────────────────────────────
// Round-2 tester feedback (B1, C3): some fields are populated only at later
// stages (Risk Level, Implementation Date, Target Completion, Site-Head-Required,
// Customer-Comment-Required, etc.). At DRAFT / PENDING_HOD we don't show their
// empty slots — only sections genuinely populated by the actor get rendered.
const isDraft = (s) => s === 'DRAFT';
// Round-L (2026-06-27): PENDING_REVIEW added — the peer-review gate
// sits before HOD, well before QA invites departments. Hide every
// "pre-QA" UI block (Department-Wise Comments, target-date extension,
// downstream risk / customer / site-head chips) at this stage too.
const isPreQA = (s) => s === 'DRAFT' || s === 'PENDING_REVIEW' || s === 'PENDING_HOD';

const ModuleExtraFields = ({ moduleKey, record }) => {
  if (!record) return null;
  const status = record.status;
  switch (moduleKey) {
    case 'capa':
      return (
        <Grid container spacing={1}>
          <Grid item xs={6}><Field label="CAPA Type" value={record.capaType} /></Grid>
          <Grid item xs={6}><Field label="Source" value={record.source} /></Grid>
          <Grid item xs={12}><Field label="Root Cause" value={record.rootCause} /></Grid>
          {/* Stage 15A (Batch-6) — multi-select codes from the 6M catalogue. */}
          {record.rootCauseCategoryCodes && (
            <Grid item xs={12}>
              <Field label="Root-cause categories"><Typography variant="body2"><RootCauseNames codes={record.rootCauseCategoryCodes} /></Typography></Field>
            </Grid>
          )}
          <Grid item xs={12}><Field label="Corrective Action" value={record.correctiveAction} /></Grid>
          <Grid item xs={12}><Field label="Preventive Action" value={record.preventiveAction} /></Grid>
          <Grid item xs={6}><Field label="Effectiveness Check Date" value={formatDate(record.effectivenessCheckDate)} /></Grid>
          <Grid item xs={6}><Field label="Linked Deviation" value={record.linkedDeviationNumber} /></Grid>
          {/* Stage 15A (Batch-8) — QRM linkage. */}
          {(record.qrmRequired || record.qrmReference) && (
            <>
              <Grid item xs={6}><Field label="QRM required" value={record.qrmRequired ? 'Yes' : 'No'} /></Grid>
              {record.qrmReference && (
                <Grid item xs={6}><Field label="QRM reference" value={record.qrmReference} /></Grid>
              )}
              {record.qrmOutcome && (
                <Grid item xs={12}><Field label="QRM outcome" value={record.qrmOutcome} /></Grid>
              )}
            </>
          )}
        </Grid>
      );
    case 'deviation':
      return (
        <Box>
          <Grid container spacing={1}>
            <Grid item xs={6}><Field label="Deviation Type" value={record.deviationType} /></Grid>
            <Grid item xs={6}><Field label="Product / Batch" value={record.productBatch} /></Grid>
            <Grid item xs={6}><Field label="Process Area" value={record.processArea} /></Grid>
            {/* Stage 15A (Batch-3) — Phase-1 Deviation fields surfaced
                from qms_deviation (V86 + V91). */}
            {record.category && (
              <Grid item xs={6}><Field label="Category" value={record.category} /></Grid>
            )}
            {record.qualitySystemName && (
              <Grid item xs={6}><Field label="Impact — Quality System" value={record.qualitySystemName} /></Grid>
            )}
            {record.impactSubtypeName && (
              <Grid item xs={6}><Field label="Impact Subtype" value={record.impactSubtypeName} /></Grid>
            )}
            <Grid item xs={6}><Field label="CAPA Required" value={record.capaRequired ? 'Yes' : 'No'} /></Grid>
            {record.capaReference && <Grid item xs={6}><Field label="CAPA Reference" value={record.capaReference} /></Grid>}
            <Grid item xs={12}><Field label="Impact Assessment" value={record.impactAssessment} /></Grid>
          </Grid>

          {/* Stage 15A (Batch-3) — repeat-of linkage + QRM gate status.
              Renders only when the Initiator/HOD has flagged a repeat
              or the Deviation is Critical (qrmRequired = true). */}
          {(record.isRepeat || record.qrmRequired) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mt: 1.5, mb: 0.5 }}>
                Escalation flags
              </Typography>
              <Grid container spacing={1}>
                {record.isRepeat && (
                  <>
                    <Grid item xs={6}><Field label="Repetitive" value="Yes" /></Grid>
                    {record.repeatOfDeviationNumber && (
                      <Grid item xs={6}><Field label="Repeats" value={record.repeatOfDeviationNumber} /></Grid>
                    )}
                  </>
                )}
                {record.qrmRequired && (
                  <>
                    <Grid item xs={6}><Field label="QRM required" value="Yes" /></Grid>
                    {record.qrmReference && (
                      <Grid item xs={6}><Field label="QRM reference" value={record.qrmReference} /></Grid>
                    )}
                    {record.qrmOutcome && (
                      <Grid item xs={12}><Field label="QRM outcome" value={record.qrmOutcome} /></Grid>
                    )}
                  </>
                )}
              </Grid>
            </>
          )}

          {/* Investigation — the TRACKQS "Investigation tab" lives inside the
              Deviation record itself. Surface the closure narrative as its own
              block once the originating-dept HOD has written it, so a closed
              Deviation is self-contained for QA review.
              Stage 15A (Batch-7) — also surface the stamped INV-number and
              the technique used. */}
          {(record.investigationSummary || record.investigationNumber
            || record.investigationTechniqueCode) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mt: 1.5, mb: 0.5 }}>
                Investigation
              </Typography>
              <Grid container spacing={1}>
                {record.investigationNumber && (
                  <Grid item xs={6}>
                    <Field label="Investigation #" value={record.investigationNumber} />
                  </Grid>
                )}
                {record.investigationTechniqueCode && (
                  <Grid item xs={6}>
                    <Field label="Technique" value={record.investigationTechniqueCode} />
                  </Grid>
                )}
                {/* P1 · Batch-3 — list of all batches screened. */}
                {record.impactedBatches && (
                  <Grid item xs={12}><Field label="Impacted batches" value={record.impactedBatches} /></Grid>
                )}
                {record.investigationSummary && (
                  <Grid item xs={12}><Field label="Investigation Summary" value={record.investigationSummary} /></Grid>
                )}
              </Grid>
            </>
          )}
        </Box>
      );
    case 'incident':
      return (
        <Box>
          <Grid container spacing={1}>
            <Grid item xs={6}><Field label="Incident Type" value={record.incidentType} /></Grid>
            <Grid item xs={6}><Field label="Sub-Type" value={record.incidentSubType} /></Grid>
            <Grid item xs={6}><Field label="Severity" value={record.severity} /></Grid>
            <Grid item xs={6}><Field label="Location" value={record.location} /></Grid>
            <Grid item xs={6}><Field label="Occurrence Date" value={formatDate(record.occurrenceDate)} /></Grid>
            <Grid item xs={6}><Field label="Injury Involved" value={record.injuryInvolved ? 'Yes' : 'No'} /></Grid>
            <Grid item xs={6}><Field label="Retesting Required" value={record.retestingRequired ? 'Yes' : 'No'} /></Grid>
            <Grid item xs={6}><Field label="Deviation Required" value={record.deviationRequired ? 'Yes' : 'No'} /></Grid>
            <Grid item xs={12}><Field label="Immediate Action" value={record.immediateAction} /></Grid>
          </Grid>

          {record.investigationDetails && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mt: 1.5, mb: 0.5 }}>
                Investigation
              </Typography>
              <Grid container spacing={1}>
                <Grid item xs={12}><Field label="Investigation Details" value={record.investigationDetails} /></Grid>
              </Grid>
            </>
          )}
        </Box>
      );
    case 'changeControl':
      // Organised by section so it mirrors the printable Change Control Form
      // (Initiation → Risk & Routing → Regulatory & Validation → Implementation).
      // Common fields like riskAssessment / customerComment are rendered by
      // the shared "Risk & Customer" block below the module section, so we
      // don't duplicate them here.
      return (
        <Box>
          {/* Initiation of Change — always shown.
              Round-2 B1 + C3: Risk Level + Implementation/Target dates aren't
              captured by the Initiator, so suppress them until QA writes them
              (status >= PENDING_QA_REVIEW). */}
          <Typography variant="caption" fontWeight={700} color="primary.main"
                      textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
            Initiation of Change
          </Typography>
          <Grid container spacing={1} sx={{ mb: 1.5 }}>
            <Grid item xs={6}><Field label="Change Type" value={record.changeType} /></Grid>
            {/* Stage 15A (Batch-2) — Phase-1 CC taxonomy + notification
                flags. Backend fields: qualitySystemName / ccSubtypeName /
                customerNotification* / regulatoryNotification*. */}
            {record.qualitySystemName && (
              <Grid item xs={6}><Field label="Change Sought For" value={record.qualitySystemName} /></Grid>
            )}
            {record.ccSubtypeName && (
              <Grid item xs={6}><Field label="QS Subtype" value={record.ccSubtypeName} /></Grid>
            )}
            {!isPreQA(status) && record.riskLevel && (
              <Grid item xs={6}><Field label="Risk Level" value={record.riskLevel} /></Grid>
            )}
            {!isPreQA(status) && record.implementationDate && (
              <Grid item xs={6}><Field label="Implementation Date" value={formatDate(record.implementationDate)} /></Grid>
            )}
            {!isPreQA(status) && record.targetCompletionDate && (
              <Grid item xs={6}><Field label="Target Completion" value={formatDate(record.targetCompletionDate)} /></Grid>
            )}
            <Grid item xs={12}><Field label="Reason for Change" value={record.changeReason} /></Grid>
          </Grid>

          {/* Stage 15A (Batch-2) — External notification intent captured at
              Draft time by the Initiator. Only rendered when the Initiator
              requested one. That it was done is shown by RecordDuties. */}
          {(record.customerNotificationRequired || record.regulatoryNotificationRequired) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
                External Notifications
              </Typography>
              <Grid container spacing={1} sx={{ mb: 1.5 }}>
                {record.customerNotificationRequired && (
                  <>
                    <Grid item xs={6}><Field label="Notify customer" value="Yes" /></Grid>
                    {record.customerNotificationEmail && (
                      <Grid item xs={6}><Field label="Customer email" value={record.customerNotificationEmail} /></Grid>
                    )}
                  </>
                )}
                {record.regulatoryNotificationRequired && (
                  <>
                    <Grid item xs={6}><Field label="Notify regulator" value="Yes" /></Grid>
                    {record.regulatoryNotificationAuthority && (
                      <Grid item xs={6}><Field label="Authority" value={record.regulatoryNotificationAuthority} /></Grid>
                    )}
                  </>
                )}
              </Grid>
            </>
          )}

          {/* Stage 15A (Batch-8) — QRM linkage for CC. Same panel as
              Deviation; surfaces the reference, outcome and completion
              timestamp when QA has flagged a QRM. */}
          {(record.qrmRequired || record.qrmReference) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
                QRM
              </Typography>
              <Grid container spacing={1} sx={{ mb: 1.5 }}>
                <Grid item xs={6}><Field label="QRM required" value={record.qrmRequired ? 'Yes' : 'No'} /></Grid>
                {record.qrmReference && (
                  <Grid item xs={6}><Field label="Reference" value={record.qrmReference} /></Grid>
                )}
                {record.qrmCompletedAt && (
                  <Grid item xs={6}><Field label="Completed" value={formatDate(record.qrmCompletedAt)} /></Grid>
                )}
                {record.qrmOutcome && (
                  <Grid item xs={12}><Field label="Outcome" value={record.qrmOutcome} /></Grid>
                )}
              </Grid>
            </>
          )}

          {/* Approval routing — Round-4 fix: only render when QA has
              actually decided (at least one flag explicitly non-null).
              Showing "No" for fields the QA hasn't touched yet was
              misleading. */}
          {!isPreQA(status) && (record.siteHeadRequired != null || record.customerCommunicationRequired != null) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
                Approval Routing
              </Typography>
              <Grid container spacing={1} sx={{ mb: 1.5 }}>
                {record.siteHeadRequired != null && (
                  <Grid item xs={6}><Field label="Site Head Required" value={record.siteHeadRequired ? 'Yes' : 'No'} /></Grid>
                )}
                {record.customerCommunicationRequired != null && (
                  <Grid item xs={6}><Field label="Customer Comm. Required" value={record.customerCommunicationRequired ? 'Yes' : 'No'} /></Grid>
                )}
              </Grid>
            </>
          )}

          {/* Regulatory + Validation */}
          {(record.regulatorySubmissionRequired || record.regulatorySubmissionReference
            || record.validationRequired || record.validationDetails || record.validationCompletionDate) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
                Regulatory &amp; Validation
              </Typography>
              <Grid container spacing={1} sx={{ mb: 1.5 }}>
                <Grid item xs={6}>
                  <Field label="Regulatory Submission Required"
                         value={record.regulatorySubmissionRequired ? 'Yes' : 'No'} />
                </Grid>
                {record.regulatorySubmissionReference && (
                  <Grid item xs={6}>
                    <Field label="Submission Reference" value={record.regulatorySubmissionReference} />
                  </Grid>
                )}
                <Grid item xs={6}>
                  <Field label="Validation Required" value={record.validationRequired ? 'Yes' : 'No'} />
                </Grid>
                {record.validationCompletionDate && (
                  <Grid item xs={6}>
                    <Field label="Validation Completion" value={formatDate(record.validationCompletionDate)} />
                  </Grid>
                )}
                {record.validationDetails && (
                  <Grid item xs={12}><Field label="Validation Details" value={record.validationDetails} /></Grid>
                )}
              </Grid>
            </>
          )}

          {/* Implementation */}
          {(record.implementationPlan || record.rollbackPlan) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mb: 0.5 }}>
                Implementation Plan
              </Typography>
              <Grid container spacing={1}>
                {record.implementationPlan && (
                  <Grid item xs={12}><Field label="Implementation Plan" value={record.implementationPlan} /></Grid>
                )}
                {record.rollbackPlan && (
                  <Grid item xs={12}><Field label="Rollback Plan" value={record.rollbackPlan} /></Grid>
                )}
              </Grid>
            </>
          )}
        </Box>
      );
    case 'marketComplaint':
      return (
        <Box>
          <Grid container spacing={1}>
            <Grid item xs={6}><Field label="Customer Name" value={record.customerName} /></Grid>
            <Grid item xs={6}><Field label="Country" value={record.customerCountry} /></Grid>
            <Grid item xs={6}><Field label="Product" value={record.productName} /></Grid>
            <Grid item xs={6}><Field label="Batch Number" value={record.batchNumber} /></Grid>
            <Grid item xs={6}><Field label="Category" value={record.complaintCategory} /></Grid>
            <Grid item xs={6}><Field label="Source" value={record.complaintSource} /></Grid>
            <Grid item xs={6}><Field label="Received Date" value={formatDate(record.receivedDate)} /></Grid>
            <Grid item xs={6}><Field label="Reportable to Authority" value={record.reportableToAuthority ? 'Yes' : 'No'} /></Grid>
            {record.authorityReportDue && <Grid item xs={6}><Field label="Report to the authority by" value={formatDate(record.authorityReportDue)} /></Grid>}
          </Grid>

          {(record.investigationFindings || record.impactAssessment || record.capaRequired != null) && (
            <>
              <Typography variant="caption" fontWeight={700} color="primary.main"
                          textTransform="uppercase" letterSpacing={0.4} display="block" sx={{ mt: 1.5, mb: 0.5 }}>
                Investigation
              </Typography>
              <Grid container spacing={1}>
                {record.capaRequired != null && (
                  <Grid item xs={6}><Field label="CAPA Required" value={record.capaRequired ? 'Yes' : 'No'} /></Grid>
                )}
                {record.impactAssessment && (
                  <Grid item xs={12}><Field label="Impact Assessment" value={record.impactAssessment} /></Grid>
                )}
                {record.investigationFindings && (
                  <Grid item xs={12}><Field label="Investigation Findings" value={record.investigationFindings} /></Grid>
                )}
              </Grid>
            </>
          )}
        </Box>
      );
    default: return null;
  }
};

// ── Status History Timeline (custom — no @mui/lab needed) ────────────────────
// Round-5 J2: no longer rendered. Kept as legacy reference until we're
// sure the per-StageSection display covers every audit-trail use case.
// eslint-disable-next-line no-unused-vars
const StatusHistoryTimeline = ({ history }) => {
  if (!history?.length) return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>No history yet.</Typography>
  );
  // Round-2 C6: sort by event time ASC so the timeline reads in the order
  // events actually happened (HOD → QA → Dept Comments → …).
  const sorted = [...history].sort((a, b) => {
    const ta = a.changedAt ? new Date(a.changedAt).getTime() : 0;
    const tb = b.changedAt ? new Date(b.changedAt).getTime() : 0;
    return ta - tb;
  });
  return (
    <Box>
      {sorted.map((h, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1.5, mb: 1.5 }}>
          {/* dot + connector */}
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.4 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: `${STATUS_COLORS[h.toStatus] || 'grey'}.main`, flexShrink: 0 }} />
            {i < sorted.length - 1 && <Box sx={{ width: 2, flex: 1, bgcolor: 'divider', mt: 0.5 }} />}
          </Box>
          {/* content — Round-3 R17: render "fromStatus → toStatus" so the
              row reads as the action that was taken, not as the current state.
              Resend bounces (any reviewer → DRAFT) get a small RESEND chip. */}
          <Box sx={{ pb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              {h.fromStatus && (
                <>
                  <Chip label={STATUS_LABELS[h.fromStatus] || h.fromStatus} size="small"
                        variant="outlined" color={STATUS_COLORS[h.fromStatus] || 'default'} />
                  <Typography variant="caption" sx={{ mx: 0.2 }}>→</Typography>
                </>
              )}
              <Chip label={STATUS_LABELS[h.toStatus] || h.toStatus} size="small" color={STATUS_COLORS[h.toStatus] || 'default'} />
              {h.fromStatus && h.fromStatus !== 'DRAFT' && h.toStatus === 'DRAFT' && (
                <Chip label="RESEND" size="small" color="warning" />
              )}
              <Typography variant="caption" color="text.secondary">
                by <strong>{h.changedByUsername}</strong> · {formatDateTime(h.changedAt)}
              </Typography>
            </Box>
            {h.comment && (
              <SafeHtml html={h.comment} sx={{ mt: 0.3, typography: 'caption', fontStyle: 'italic', color: 'text.secondary' }} />
            )}
          </Box>
        </Box>
      ))}
    </Box>
  );
};

// ── Record audit trail accordion (Stage 15A Batch-9) ──────────────────────
// Lazy-loaded on expand; reads /api/v1/audit/record/{type}/{id}. Each
// row shows field label + old → new + actor + timestamp + reason, with
// a chip for the change kind (CREATE / UPDATE / DELETE).
const AUDIT_RECORD_TYPE = {
  changeControl:    'CHANGE_CONTROL',
  capa:             'CAPA',
  deviation:        'DEVIATION',
  incident:         'INCIDENT',
  marketComplaint:  'MARKET_COMPLAINT',
};

const KIND_COLOR = { CREATE: 'success', UPDATE: 'info', DELETE: 'error' };

const RecordAuditTrailPanel = ({ moduleKey, recordId }) => {
  const [rows, setRows]         = useState(null);  // null = not yet loaded
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);
  const recordType = AUDIT_RECORD_TYPE[moduleKey];

  const load = async () => {
    if (!recordType || !recordId || rows != null) return;
    setLoading(true); setError(null);
    try {
      const { data } = await getRecordChangeLogApi(recordType, recordId);
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load the audit trail.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  if (!recordType) return null;

  return (
    <Accordion
      sx={{ boxShadow: 'none', border: '1px solid',
            borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}
      onChange={(_, expanded) => { if (expanded) load(); }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="body2" fontWeight={700}>Audit trail</Typography>
        {rows != null && (
          <Chip size="small" sx={{ ml: 1 }} label={`${rows.length} change${rows.length === 1 ? '' : 's'}`} />
        )}
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        {loading && <Typography variant="body2" color="text.secondary">Loading…</Typography>}
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {rows && rows.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No field-level changes have been logged on this record yet.
          </Typography>
        )}
        {rows && rows.length > 0 && (
          <Stack spacing={1}>
            {rows.map((r) => (
              <Paper key={r.id} variant="outlined" sx={{ p: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Chip size="small" label={r.changeKind || 'UPDATE'}
                        color={KIND_COLOR[r.changeKind] || 'default'} />
                  <Typography variant="body2" fontWeight={600}>
                    {r.fieldLabel || r.fieldKey}
                  </Typography>
                  <Box sx={{ flex: 1 }} />
                  <Typography variant="caption" color="text.secondary">
                    {r.changedByName || `#${r.changedById}`} ·{' '}
                    {r.changedAt ? new Date(r.changedAt).toLocaleString() : ''}
                  </Typography>
                </Stack>
                {(r.oldValue != null || r.newValue != null) && (
                  <Box sx={{ mt: 0.5, fontSize: '0.8rem',
                             display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 1, alignItems: 'start' }}>
                    <Box sx={{ p: 0.75, bgcolor: 'error.50', borderRadius: 0.5,
                               textDecoration: r.oldValue ? 'line-through' : 'none',
                               color: 'error.dark', wordBreak: 'break-word' }}>
                      {r.oldValue || <em>(empty)</em>}
                    </Box>
                    <Typography variant="caption" sx={{ pt: 0.5 }}>→</Typography>
                    <Box sx={{ p: 0.75, bgcolor: 'success.50', borderRadius: 0.5,
                               color: 'success.dark', wordBreak: 'break-word' }}>
                      {r.newValue || <em>(empty)</em>}
                    </Box>
                  </Box>
                )}
                {r.reason && (
                  <Typography variant="caption" color="text.secondary"
                              display="block" fontStyle="italic" sx={{ mt: 0.5 }}>
                    {r.reason}
                  </Typography>
                )}
              </Paper>
            ))}
          </Stack>
        )}
      </AccordionDetails>
    </Accordion>
  );
};

// ── Workflow Buttons ──────────────────────────────────────────────────────────
const WorkflowButtons = ({ record, moduleKey, onAction }) => {
  if (!record) return null;
  const { status, allowedTransitions = [] } = record;
  const primaryForward = getPrimaryForward(allowedTransitions);
  const submitLabel = record.resendCount > 0 ? 'Resend the Record'
                    : liveActions(record, { primaryLabel: 'Submit for Review' }).desc.primaryLabel;

  return (
    <Stack direction="row" flexWrap="wrap" spacing={1} useFlexGap>
      {/* Submit — from DRAFT. Label changes to "Resend the Record" if HOD has
          previously sent it back (resendCount > 0). Per tester Round-2 B3. */}
      {status === 'DRAFT' && (
        <Button variant="contained" size="small" color="primary"
          onClick={() => onAction('submit', submitLabel)}>
          {submitLabel}
        </Button>
      )}

      {/* Approve / Forward — canonical next step.
          Round-3 R9: hidden at DRAFT (only Submit-for-Review should show there).
          Round-3 R10: at PENDING_HOD the label reads "Review" since the HOD
          is performing the review (they're not approving the change itself). */}
      {status !== 'DRAFT' && primaryForward.length > 0 && (
        <Button variant="contained" size="small" color="success"
          onClick={() => onAction('approve',
              status === 'PENDING_HOD' ? 'Review' : 'Approve / Forward')}>
          {status === 'PENDING_HOD' ? 'Review' : 'Approve / Forward'}
        </Button>
      )}

      {/* Close — when CLOSED is an allowed transition */}
      {allowedTransitions.includes('CLOSED') && (
        <Button variant="contained" size="small" color="success"
          onClick={() => onAction('close', 'Close Record')}>
          Close Record
        </Button>
      )}

      {/* Optional branch buttons */}
      {[...BRANCH_TRANSITIONS].filter((t) => allowedTransitions.includes(t)).map((t) => (
        <Button key={t} variant="outlined" size="small" color="primary"
          onClick={() => onAction('transition', ACTION_LABELS[t], t)}>
          {ACTION_LABELS[t]}
        </Button>
      ))}

      {/* Reject — Round-2 tester feedback: Reject is only acceptable at HOD
          Assessment stage. QA / RA / Site Head / Customer / Head-QA all use
          Resend (send back to Initiator) instead. */}
      {allowedTransitions.includes('REJECTED') && status === 'PENDING_HOD' && (
        <Button variant="outlined" size="small" color="error"
          onClick={() => onAction('reject', 'Reject / Send Back')}>
          Reject
        </Button>
      )}

      {/* Rejected or reopened: the raiser takes it back to draft, corrects it and submits it again. */}
      {['REJECTED', 'REOPENED'].includes(status) && record.workflow && (
        record.workflow.canReturnToDraft ? (
          <Button variant="contained" size="small"
            onClick={() => onAction('transition', 'Return to Draft', 'DRAFT')}>
            Return to Draft
          </Button>
        ) : (
          <Typography variant="body2" color="text.secondary">
            The person who raised this record can return it to draft, correct it and submit it again.
          </Typography>
        )
      )}

      {/* Reopen — from CLOSED, Head QA only */}
      {status === 'CLOSED' && record.workflow?.canReopen && (
        <Button variant="outlined" size="small" color="warning"
          onClick={() => onAction('reopen', 'Reopen Record')}>
          Reopen
        </Button>
      )}
    </Stack>
  );
};

// ══════════════════════════════════════════════════════════════════════════════

// Key facts strip under the record title: who raised it, where, when, the
// target date (same rule as the dashboard), age, and who acts next.
const RecordFacts = ({ record, meta }) => {
  const fmt = (v) => (v ? new Date(String(v).length <= 10 ? `${v}T00:00:00` : v)
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const items = [
    { label: 'Raised by', value: record.raisedByName || record.initiatorName || record.createdBy || '—' },
    { label: 'Department', value: record.department || '—' },
    { label: 'Raised on', value: fmt(record.createdAt) },
  ];
  const capa = record.linkedCapaNumber || record.capaReference;
  if (capa) items.push({ label: 'CAPA', value: capa });
  if (meta?.deadline) {
    const d = meta.daysLeft;
    items.push({
      label: meta.open ? 'Target date' : 'Target was',
      value: fmt(meta.deadline),
      note: !meta.open ? null : meta.overdue ? `${-d} day${d === -1 ? '' : 's'} late` : d === 0 ? 'due today' : `in ${d} days`,
      tone: meta.overdue ? '#B91C1C' : meta.open && d <= 7 ? '#B45309' : null,
    });
  }
  if (meta?.ageDays != null) items.push({ label: meta.open ? 'Open for' : 'Took', value: `${meta.ageDays} days` });
  if (meta?.open) items.push({ label: 'Waiting on', value: meta.myAction ? 'You' : meta.waitingOn, highlight: meta.myAction });
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', mt: 1.5, border: '1px solid #EEF0F4', borderRadius: '10px',
               bgcolor: '#FAFBFD', overflow: 'hidden' }}>
      {items.map((it) => (
        <Box key={it.label} sx={{ px: 1.75, py: 1, minWidth: 120, flex: '1 1 auto', borderRight: '1px solid #EEF0F4' }}>
          <Typography sx={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: 'text.secondary' }}>
            {it.label}
          </Typography>
          <Typography variant="body2" fontWeight={700} noWrap
                      sx={{ color: it.tone || (it.highlight ? '#1565C0' : 'text.primary'), textTransform: it.label === 'Waiting on' ? 'capitalize' : 'none' }}>
            {it.value}
            {it.note && <Typography component="span" variant="caption" sx={{ ml: 0.75, fontWeight: 700, color: it.tone || 'text.secondary' }}>{it.note}</Typography>}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

const RecordDetailDrawer = ({ open, onClose, recordId, moduleKey, onUpdated, meta }) => {
  const { user: currentUser } = useAuth();
  const dlg = useResponsiveDialog();
  const [record, setRecord]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  // Round-4 G1 (=R7): attachment count for the small chip in the header.
  const [attachmentCount, setAttachmentCount] = useState(0);
  // Round-N (2026-07-04) tester CC-Point-2 · new "Report" ask —
  // in-flight flag for the Download-PDF button spinner.
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    if (!record?.id) return;
    setDownloadingPdf(true);
    try {
      const res = await downloadRecordReportPdfApi(moduleKey, record.id);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url  = window.URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `${record.recordNumber || record.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      // Round-N follow-up: when the axios responseType is 'blob' the
      // error body is also a Blob, so err.response.data.message is
      // undefined. Read the blob as text and try to extract the JSON
      // error message so the user sees the actual root cause.
      let msg = 'Failed to generate the PDF report.';
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          msg = parsed.message || parsed.error || msg;
        } catch { /* leave default */ }
      } else if (data?.message) {
        msg = data.message;
      }
      setError(msg);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Workflow action dialog state
  const [wfOpen, setWfOpen]           = useState(false);
  const [raisingCapa, setRaisingCapa] = useState(false);
  const [wfAction, setWfAction]       = useState(null);       // 'submit' | 'approve' | etc.
  const [wfLabel, setWfLabel]         = useState('');
  const [wfTargetStatus, setWfTarget] = useState(null);       // for /transition

  const apis        = useMemo(() => MODULE_APIS[moduleKey] || {}, [moduleKey]);
  const commonSlug  = useMemo(() => MODULE_META[moduleKey]?.commonSlug, [moduleKey]);
  const isTerminal  = ['CLOSED', 'CANCELLED'].includes(record?.status);

  const fetchRecord = useCallback(async () => {
    if (!recordId || !apis.getById) return;
    setLoading(true);
    setError(null);
    try {
      // The live workflow is loaded alongside; without it the screen falls back
      // to the built-in wording and the server still checks every move.
      const [{ data }, workflow] = await Promise.all([
        apis.getById(recordId),
        commonSlug ? getRecordWorkflowApi(commonSlug, recordId).then((r) => r.data?.data).catch(() => null) : null,
      ]);
      setRecord({ ...(data?.data || data), workflow });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load record.');
    } finally {
      setLoading(false);
    }
  }, [recordId, apis, commonSlug]);

  useEffect(() => {
    if (open && recordId) fetchRecord();
    if (!open) setRecord(null);
  }, [open, recordId, fetchRecord]);

  // Open workflow action dialog
  const handleAction = (action, label, targetStatus = null) => {
    setWfAction(action);
    setWfLabel(label);
    setWfTarget(targetStatus);
    setWfOpen(true);
  };

  // Execute workflow action after comment confirmed + password e-signed.
  // extras.signaturePassword carries the Part-11 password so the server-side
  // gate can write the dedicated qms_esignatures row (Block #11).
  const handleConfirm = async (comment, extras = {}) => {
    const fn = apis[wfAction];
    if (!fn) throw new Error(`No API for action: ${wfAction}`);

    if (wfAction === 'transition') {
      await apis.transition(recordId, {
        targetStatus: wfTargetStatus,
        comment,
        signaturePassword: extras.signaturePassword,
        signatureMeaning: ['APPROVED','CLOSED','VERIFIED'].includes(wfTargetStatus)
          ? 'APPROVAL'
          : wfTargetStatus === 'REJECTED' ? 'REJECTION' : 'RESPONSIBILITY',
      });
    } else {
      await fn(recordId, comment, { signaturePassword: extras.signaturePassword });
    }
    await fetchRecord();   // refresh record in drawer
    onUpdated?.();         // refresh parent list
  };

  const refNum  = record?.recordNumber || record?.capaNumber || record?.deviationNumber
                || record?.incidentNumber || record?.complaintNumber || record?.ccNumber
                || `#${record?.id}`;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="lg"
        fullWidth
        scroll="paper"
        {...dlg}
        PaperProps={{ sx: {
          display: 'flex',
          flexDirection: 'column',
          // Keep the dialog tall enough that the workflow stepper + several
          // StageSections + sticky action bar all fit without aggressive
          // internal scroll on a typical 1080p viewport.
          height: { xs: '100%', sm: '92vh' },
          maxHeight: { xs: '100%', sm: '92vh' },
        }}}
      >
        {/* Header */}
        <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'flex-start', gap: 1,
                   flexDirection: { xs: 'column-reverse', sm: 'row' } }}>
          <Box sx={{ flex: 1, minWidth: 0, width: { xs: '100%', sm: 'auto' } }}>
            {record && (
              <>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>{refNum}</Typography>
                <Typography variant="h6" fontWeight={700} lineHeight={1.3} sx={{ mt: 0.25, overflowWrap: 'anywhere' }}>
                  {record.title}
                </Typography>
                {/* Round-3 R5: hide the status chip in DRAFT — the workflow
                    stepper below already shows "Initiation" at that stage and
                    the redundant chip clutters a half-empty record.
                    Round-3 R7: surface Change Type + attachment count on
                    every status. */}
                <Box sx={{ display: 'flex', gap: 1, mt: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                  {record.status !== 'DRAFT' && <StatusChip status={record.status} />}
                  {/* Round-5 H2: drop the default "Medium" priority chip.
                      Show a Risk Level chip ONLY after QA has set category. */}
                  {record.category && (
                    <Chip size="small"
                          label={`Risk: ${record.category}`}
                          color={record.category === 'Critical' ? 'error'
                               : record.category === 'Major'    ? 'warning'
                               : record.category === 'Minor'    ? 'info' : 'default'} />
                  )}
                  {moduleKey === 'changeControl' && record.changeType && (
                    <Chip size="small" variant="outlined" label={`Change Type: ${record.changeType}`} />
                  )}
                  {attachmentCount > 0 && (
                    <Chip size="small" variant="outlined" color="primary"
                          label={`${attachmentCount} attachment${attachmentCount !== 1 ? 's' : ''}`} />
                  )}
                  {!meta && record.overdue && <Chip label="Overdue" size="small" color="error" icon={<WarnIcon />} />}
                </Box>
                <RecordFacts record={record} meta={meta} />
              </>
            )}
            {!record && !loading && <Typography variant="h6" fontWeight={700}>Record Detail</Typography>}
          </Box>
          {/* On a phone the buttons get their own row above the title; Close stays in the corner. */}
          <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0, flexWrap: { xs: 'wrap', sm: 'nowrap' },
                     position: 'relative', width: { xs: '100%', sm: 'auto' }, pr: { xs: 5, sm: 0 } }}>
            <Tooltip title="Refresh"><IconButton size="small" onClick={fetchRecord} disabled={loading}><RefreshIcon fontSize="small" /></IconButton></Tooltip>
            {record?.id && canOn(record, 'PRINT_REPORT') && (
              <Button size="small" variant="outlined" startIcon={<PictureAsPdfIcon />}
                      onClick={handleDownloadPdf} disabled={downloadingPdf} sx={{ whiteSpace: 'nowrap' }}>
                {downloadingPdf ? 'Preparing…' : 'Download PDF'}
              </Button>
            )}
            {canRaiseCapaFrom(moduleKey) && record?.workflow?.can?.includes('RAISE_CAPA') && (
              <Button size="small" variant="outlined" onClick={() => setRaisingCapa(true)} sx={{ whiteSpace: 'nowrap' }}>
                Raise CAPA
              </Button>
            )}
            {canOn(record, 'CANCEL') && (
              <Button size="small" variant="outlined" color="error" startIcon={<CancelIcon />}
                      onClick={() => handleAction('cancel', 'Cancel Record')} sx={{ whiteSpace: 'nowrap' }}>
                Cancel record
              </Button>
            )}
            <Tooltip title="Close">
              <IconButton size="small" onClick={onClose} sx={{ position: { xs: 'absolute', sm: 'static' }, top: 0, right: 0 }}><CloseIcon fontSize="small" /></IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Body */}
        <Box sx={{ flex: 1, overflow: 'auto', px: 3, py: 2 }}>
          {loading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={32} /></Box>}
          {error && <Alert severity="error">{error}</Alert>}

          {record && !loading && (
            <>
              {/* Workflow stage pipeline — visual position in the approval flow */}
              <WorkflowStageStepper moduleKey={moduleKey} status={record.status} record={record} />

              <ReturnReason moduleKey={moduleKey} record={record} />

              <RecordDuties record={record} type={record.recordType} onRaiseCapa={() => setRaisingCapa(true)}
                            onChanged={async () => { await fetchRecord(); onUpdated?.(); }} />

              {/* Stage-aware action panel — Change Control only.
                  Renders the right inputs for the current status, then
                  bundles "save fields" and "transition" into one click. */}
              {moduleKey === 'changeControl' && (
                <ChangeControlStagePanel record={record} onUpdated={async () => {
                  await fetchRecord();
                  onUpdated?.();
                }} />
              )}

              {moduleKey === 'marketComplaint' && (
                <MarketComplaintStagePanel record={record} onUpdated={async () => {
                  await fetchRecord();
                  onUpdated?.();
                }} />
              )}

              {moduleKey === 'deviation' && (
                <DeviationStagePanel record={record} onUpdated={async () => {
                  await fetchRecord();
                  onUpdated?.();
                }} />
              )}

              {moduleKey === 'incident' && (
                <IncidentStagePanel record={record} onUpdated={async () => {
                  await fetchRecord();
                  onUpdated?.();
                }} />
              )}

              {moduleKey === 'capa' && (
                <CapaStagePanel record={record} onUpdated={async () => {
                  await fetchRecord();
                  onUpdated?.();
                }} />
              )}

              <FinishedRecord moduleKey={moduleKey} record={record} currentUser={currentUser} />

              {/* Banners */}
              {record.deviationRequired && (
                <Alert severity="warning" sx={{ mb: 2 }} icon={<WarnIcon />}>
                  This incident requires a <strong>Deviation</strong> record to be opened.
                </Alert>
              )}

              {/* Common fields — Round-4 F3: hidden for the 5 modules whose
                  stage panel renders the linear flow. The Draft StageSection
                  already shows Raised By (via SectionStamp), Department,
                  Raised Date, Product/Material, Material Code etc. — and
                  the downstream StageSections show Closed Date / Approved By
                  / Approval Comments on the CLOSED + Head QA sections.
                  Showing them again here was duplicative.
                  Kept for modules with no linear flow yet (none currently). */}
              {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey) && (
                <Grid container spacing={2}>
                  <Grid item xs={6}><Field label="Raised By" value={record.raisedByName || record.createdBy} /></Grid>
                  {!isDraft(record.status) && (
                    <Grid item xs={6}><Field label="Assigned To" value={record.assignedToName} /></Grid>
                  )}
                  <Grid item xs={6}><Field label="Department" value={record.department} /></Grid>
                  {!isDraft(record.status) && (
                    <Grid item xs={6}><Field label="Due Date" value={formatDate(record.dueDate)} /></Grid>
                  )}
                  {record.createdAt && (
                    <Grid item xs={6}><Field label="Raised Date" value={formatDate(record.createdAt)} /></Grid>
                  )}
                  {record.closedDate && <Grid item xs={6}><Field label="Closed Date" value={formatDate(record.closedDate)} /></Grid>}
                  {record.approvedByName && <Grid item xs={6}><Field label="Approved By" value={record.approvedByName} /></Grid>}
                  {record.approvalComments && <Grid item xs={12}><Field label="Approval Comments" value={record.approvalComments} /></Grid>}
                  {!isDraft(record.status) && record.description && (
                    <Grid item xs={12}><Field label="Description" value={record.description} /></Grid>
                  )}
                </Grid>
              )}

              {/* Round-4 F4: for modules whose stage panel renders the
                  linear flow (CC / CAPA / Dev / Inc / MC), the drawer hides
                  every section that the linear flow already covers:
                    • Module Details (Initiation, Approval Routing, etc.)
                    • Risk & Customer
                    • Verification of Implementation
                    • Line Items accordion (lives inside Draft StageSection)
                  Dept Comments accordion + Target Date Extension stay
                  because they're functional UIs (invite depts / request
                  extension), not just read-only summaries. */}
              {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey)
                && !isDraft(record.status) && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="caption" fontWeight={700} textTransform="uppercase" letterSpacing={0.5} color="text.secondary">
                    Module Details
                  </Typography>
                  <Box sx={{ mt: 1.5 }}>
                    <ModuleExtraFields moduleKey={moduleKey} record={record} />
                  </Box>
                </>
              )}

              {/* ── Common QMS sections — work uniformly for every module ──────── */}
              {commonSlug && recordId && (
                <>
                  {/* Risk + categorisation + customer block — Round-4 F4
                      hidden for linear-flow modules (RoQaPhase2View / QA
                      Decision Summary cover it). */}
                  {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey) &&
                   (record.initialAssessment || record.riskAssessment || record.category
                    || record.customerCommunicationRequired || record.customerComment) && (
                    <>
                      <Divider sx={{ my: 2 }} />
                      <Typography variant="caption" fontWeight={700} textTransform="uppercase"
                                  letterSpacing={0.5} color="text.secondary">
                        Risk &amp; Customer
                      </Typography>
                      <Grid container spacing={1} sx={{ mt: 0.5, mb: 1 }}>
                        {record.category && <Grid item xs={6}><Field label="Category" value={record.category} /></Grid>}
                        {record.customerCommunicationRequired != null && (
                          <Grid item xs={6}>
                            <Field label="Customer Comm. Required"
                                   value={record.customerCommunicationRequired ? 'Yes' : 'No'} />
                          </Grid>
                        )}
                        {record.customerCommunicationRequired && record.customerRepresentative && (
                          <Grid item xs={6}><Field label="Customer Rep" value={record.customerRepresentative} /></Grid>
                        )}
                        {record.initialAssessment && (
                          <Grid item xs={12}><Field label="HOD Initial Assessment" value={record.initialAssessment} /></Grid>
                        )}
                        {record.riskAssessment && (
                          <Grid item xs={12}><Field label="QA Risk Assessment" value={record.riskAssessment} /></Grid>
                        )}
                        {record.customerComment && (
                          <Grid item xs={12}><Field label="Customer Comment" value={record.customerComment} /></Grid>
                        )}
                      </Grid>
                    </>
                  )}

                  {/* Verification phase — Round-4 F4 hidden for linear-flow
                      modules (RoVerificationView covers it). */}
                  {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey) &&
                   (record.verificationActionTaken || record.verificationEffectiveOn
                    || record.verificationDocumentsReissue != null
                    || record.verificationOtherComments
                    || record.verificationRegCommunication) && (
                    <>
                      <Typography variant="caption" fontWeight={700} textTransform="uppercase"
                                  letterSpacing={0.5} color="text.secondary">
                        Verification of Implementation
                      </Typography>
                      <Grid container spacing={1} sx={{ mt: 0.5, mb: 1 }}>
                        {record.verificationActionTaken && (
                          <Grid item xs={12}><Field label="Action Taken" value={record.verificationActionTaken} /></Grid>
                        )}
                        {record.verificationEffectiveOn && (
                          <Grid item xs={6}><Field label="Effective On" value={formatDate(record.verificationEffectiveOn)} /></Grid>
                        )}
                        {record.verificationDocumentsReissue != null && (
                          <Grid item xs={6}>
                            <Field label="Docs Reissue"
                                   value={record.verificationDocumentsReissue ? 'Yes' : 'No'} />
                          </Grid>
                        )}
                        {record.verificationRegCommunication && (
                          <Grid item xs={12}><Field label="Reg. Communication" value={record.verificationRegCommunication} /></Grid>
                        )}
                        {record.verificationOtherComments && (
                          <Grid item xs={12}><Field label="Other Comments" value={record.verificationOtherComments} /></Grid>
                        )}
                      </Grid>
                    </>
                  )}

                  {/* Line Items accordion — Round-4 F4 hidden for linear-flow
                      modules (RoDraftView mounts QmsLineItemsSection inline). */}
                  {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey) && (
                    <>
                      <Divider sx={{ my: 2 }} />
                      <Accordion defaultExpanded disableGutters elevation={0}
                                 sx={{ '&:before': { display: 'none' }, border: '1px solid',
                                        borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                          <Typography variant="body2" fontWeight={700}>Line Items</Typography>
                        </AccordionSummary>
                        <AccordionDetails>
                          <QmsLineItemsSection
                            commonSlug={commonSlug}
                            recordId={recordId}
                            readOnly={isTerminal}
                          />
                        </AccordionDetails>
                      </Accordion>
                    </>
                  )}

                  {/* The record's files: one list for every module and status.
                      A finished record keeps them readable but takes no more. */}
                  {recordId && (
                    <StageAttachments
                      moduleKey={moduleKey}
                      recordId={recordId}
                      readOnly={takesNoMoreFiles(record.status)}
                      onCount={setAttachmentCount}
                    />
                  )}

                  {recordId && <RecordDocuments moduleKey={moduleKey} recordId={recordId} />}

                  {/* Department comments — Round-2 B1: hidden in DRAFT and
                      PENDING_HOD because depts haven't been invited yet. At
                      PENDING_QA_REVIEW we DO show it (QA invites depts here)
                      and on every downstream stage as read-only history.
                      Round-L (2026-06-27): for the 5 linear-flow modules
                      the panel already mounts QmsDepartmentCommentsSection
                      inline at the QA + Dept-Comment stages, and surfaces
                      the read-only history in past StageSections — having
                      the drawer-level accordion too creates a duplicate
                      "Department-Wise Comments" block below the action
                      bar. Hide it for those 5 modules. */}
                  {!['changeControl','capa','deviation','incident','marketComplaint'].includes(moduleKey)
                    && !isPreQA(record.status) && (
                    <Accordion defaultExpanded disableGutters elevation={0}
                               sx={{ '&:before': { display: 'none' }, border: '1px solid',
                                      borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}>
                      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography variant="body2" fontWeight={700}>Department-Wise Comments</Typography>
                      </AccordionSummary>
                      <AccordionDetails>
                        <QmsDepartmentCommentsSection
                          commonSlug={commonSlug}
                          recordId={recordId}
                          currentUser={currentUser}
                          recordTargetDate={record?.targetCompletionDate}
                        />
                      </AccordionDetails>
                    </Accordion>
                  )}

                  {moduleKey !== 'changeControl' && !['DRAFT', 'PENDING_REVIEW'].includes(record.status) && (
                    <InvestigationSection slug={commonSlug} recordId={recordId} status={record.status} problem={record.title} />
                  )}

                  {/* Target date extension — only meaningful once the target
                      completion date exists (set by QA). Hidden until then. */}
                  {!isPreQA(record.status) && record.targetCompletionDate && (
                    <Accordion disableGutters elevation={0}
                               sx={{ '&:before': { display: 'none' }, border: '1px solid',
                                      borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}>
                      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography variant="body2" fontWeight={700}>Target Date Extension</Typography>
                      </AccordionSummary>
                      <AccordionDetails>
                        <TargetDateExtensionPanel
                          canRequest={canOn(record, 'EXTENSION_REQUEST')}
                          commonSlug={commonSlug}
                          recordId={recordId}
                          currentTargetDate={record.targetCompletionDate}
                          /* P1 · Batch-3 — parent summary so the approver
                             sees what they're extending without leaving the
                             dialog. */
                          parentRecord={{
                            recordNumber: record.recordNumber,
                            title:        record.title,
                            status:       record.status,
                            raisedByName: record.raisedByName || record.initiatorName,
                            priority:     record.priority,
                          }}
                        />
                      </AccordionDetails>
                    </Accordion>
                  )}

                  {/* Stage 15A (Batch-9) — Per-record audit trail with
                      field-level old → new diffs. Backend has shipped
                      RecordChangeLog since Phase 4 Stage 1E; this panel
                      finally surfaces it inside the drawer so inspectors
                      can audit a single record without leaving it. */}
                  <RecordSignatures slug={commonSlug} recordId={recordId} status={record.status} />
                  <RecordAuditTrailPanel moduleKey={moduleKey} recordId={recordId} />
                </>
              )}

              {/* Round-5 J2: Status History block removed for every module.
                  Each past StageSection now stamps actor + date and surfaces
                  the transition Remark / Justification (Round-5 H5), so the
                  separate timeline at the bottom is redundant. */}
            </>
          )}
        </Box>

        {/* Workflow buttons footer.
            Round-3 R14 + R30: For every module that has a per-stage embedded
            action bar (CC + CAPA + Deviation + Incident + MarketComplaint),
            hide this drawer footer at the stages where the panel renders its
            own bottom bar. Terminal states have no panel buttons, so the
            drawer footer remains so those records can be reopened. */}
        {record && (() => {
          // DRAFT included: a second Submit down here would skip saving the form's edits.
          const panelStages = [
            'DRAFT',
            // Round-L (2026-06-27): PENDING_REVIEW added — every module's
            // panel now owns the action buttons at the peer-review stage
            // (Submit-to-HOD + Send-back-to-Initiator live on the
            // StickyActionBar). Without this the legacy drawer footer
            // also rendered an "Approve / Forward" button below.
            'PENDING_REVIEW',
            'PENDING_HOD','PENDING_QA_REVIEW','PENDING_DEPT_COMMENT',
            'PENDING_RA_REVIEW','PENDING_SITE_HEAD','PENDING_CUSTOMER_COMMENT',
            'PENDING_HEAD_QA','PENDING_INVESTIGATION','PENDING_ATTACHMENTS',
            'PENDING_VERIFICATION','PENDING_VERIFICATION_REVIEW',
            'PENDING_CLOSURE','PENDING_CLOSURE_HOD','PENDING_FINAL_CLOSURE',
          ];
          const panelOwnsButtons = (['changeControl','capa','deviation',
                                     'incident','marketComplaint'].includes(moduleKey)
                                   && panelStages.includes(record.status));
          if (panelOwnsButtons) return null;
          return (
            <Paper elevation={3} sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
              <WorkflowButtons record={record} moduleKey={moduleKey} onAction={handleAction} />
            </Paper>
          );
        })()}
      </Dialog>

      <RaiseCapaDialog open={raisingCapa} moduleKey={moduleKey} record={record}
                       onClose={() => setRaisingCapa(false)}
                       onRaised={async () => { await fetchRecord(); onUpdated?.(); }} />

      <WorkflowActionDialog
        open={wfOpen}
        onClose={() => setWfOpen(false)}
        onConfirm={handleConfirm}
        action={wfAction}
        actionLabel={wfLabel}
        recordTitle={record?.title}
      />
    </>
  );
};

export default RecordDetailDrawer;
