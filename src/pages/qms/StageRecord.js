import React, { useEffect, useState } from 'react';
import { Alert, Box, Chip, Grid, Stack, Typography } from '@mui/material';
import SafeHtml from '../../components/SafeHtml';
import { formatDate, formatDateTimeAmPm, stripHtmlForRequired } from '../../utils/helpers';
import { listDeptCommentsApi } from '../../api/qmsCommonApi';
import { MODULE_META, STATUS_LABELS, getWorkflowStages } from './qmsConstants';
import { StageSection } from './LinearFlow';
import { ChangeDocument } from './DmsDocumentLink';
import QmsLineItemsSection from './QmsLineItemsSection';
import QmsDepartmentAttachmentsSection from './QmsDepartmentAttachmentsSection';
import { RootCauseNames } from './rootCauses';

/**
 * What every finished step of a quality record shows, for all five record
 * types: the fields filled at that step, the remark that was signed, and why
 * the record came back. One list per type, so a field that is on a form is
 * also readable afterwards, while the record moves on and after it is closed.
 *
 * Field: [key, label, type] with type text (default) | html | date | datetime | yn | code
 */
/** Full name of the raiser, where the history knows it. */
const raiserName = (r) => (r.statusHistory || []).find((h) => h.changedByUsername === r.raisedByName)?.changedByName || r.raisedByName;

const VERIFICATION = [
  ['verificationActionTaken', 'Action Taken / Documents Closed', 'html'],
  ['verificationEffectiveOn', 'Effective / Implemented On', 'date'],
  ['verificationOtherComments', 'Other Comments', 'html'],
];
const COMMON = [['title', 'Title'], ['department', 'Department'], ['priority', 'Priority', 'code']];

const CC_QA_1 = [['category', 'Risk Level'], ['preRemark', 'Pre-Remark', 'html']];
const CC_QA_2 = [
  ['comments', 'Post Remark / Justification', 'html'],
  ['qaEvaluationRemark', 'QA Evaluation Remark', 'html'],
  ['riskAssessment', 'Risk Assessment', 'html'],
  ['siteHeadRequired', 'Site Head Required', 'yn'],
  ['customerCommunicationRequired', 'Customer Communication Required', 'yn'],
  ['customerRepresentative', 'Customer Representative'],
];

export const STAGE_FIELDS = {
  capa: {
    DRAFT: [...COMMON,
      ['capaOrigin', 'CAPA Origin', 'code'], ['parentRecordNumber', 'Parent Record'],
      ['capaType', 'CAPA Type'], ['source', 'Source'], ['referenceDocumentNo', 'Reference Document No.'],
      ['productName', 'Product Name'], ['batchNumber', 'Batch Number'],
      ['description', 'Reason / Preliminary Investigation', 'html'], ['interimControls', 'Interim Controls', 'html']],
    PENDING_HOD: [
      ['correctiveAction', 'Initial Remedial Action', 'html'], ['preventiveAction', 'Preventive Action', 'html'],
      ['rootCause', 'Root Cause Analysis', 'html'], ['rootCauseCategoryCodes', 'Root-cause categories', 'causes']],
    PENDING_QA_REVIEW: [['siteHeadRequired', 'Site Head Required', 'yn']],
    PENDING_SITE_HEAD: [['comments', 'Comments / Concurrence', 'html']],
    PENDING_VERIFICATION: VERIFICATION,
    PENDING_VERIFICATION_REVIEW: [
      ['verificationReviewComment', 'QA Review of Verification', 'html'], ['qrmRequired', 'QRM Required', 'yn'],
      ['qrmReference', 'QRM Reference'], ['qrmOutcome', 'QRM Outcome', 'html'],
      ['tcdJustification', 'TCD Justification', 'html'],
      ['assessmentFrequency', 'Effectiveness checks', 'code'], ['assessmentCount', 'Number of checks']],
  },
  deviation: {
    DRAFT: [...COMMON,
      ['parentIncidentNumber', 'Parent Incident'], ['deviationType', 'Deviation Type'], ['shift', 'Shift'],
      ['modeOfIntimation', 'Mode of Intimation'], ['observationDate', 'Observation Date / Time', 'datetime'],
      ['productBatch', 'Product / Batch'], ['processArea', 'Process Area'], ['dueDate', 'Due Date', 'date'],
      ['batchNumber', 'Batch No.'], ['arNumber', 'AR No.'], ['equipmentNo', 'Equipment No.'], ['documentNo', 'Document / SOP No.'],
      ['regulatoryReportable', 'Regulatory Reportable', 'yn'],
      ['qualitySystemName', 'Impact — Quality System'], ['impactSubtypeName', 'Impact Subtype'],
      ['category', 'Category (severity)'], ['isRepeat', 'Repetitive deviation', 'yn'],
      ['repeatOfDeviationNumber', 'Earlier Deviation'], ['description', 'Description', 'html']],
    PENDING_HOD: [
      ['riskAssessment', 'Risk Assessment', 'html'], ['impactAssessment', 'Impact Assessment', 'html'],
      ['investigationRequired', 'Investigation required', 'yn'], ['capaRequired', 'CAPA Required', 'yn'],
      ['linkedCapaNumber', 'Linked CAPA #']],
    PENDING_QA_REVIEW: [
      ['siteHeadRequired', 'Site Head Required', 'yn'], ['customerCommentRequired', 'Customer Comment Required', 'yn']],
    PENDING_RA_REVIEW: [
      ['regulatorySubmissionRequired', 'Regulatory Submission Required', 'yn'],
      ['regulatorySubmissionReference', 'Submission Reference'], ['comments', 'Comments / Concurrence', 'html']],
    PENDING_CUSTOMER_COMMENT: [
      ['customerRepresentative', 'Customer Representative'], ['customerComment', 'Customer Response / Feedback', 'html']],
    PENDING_VERIFICATION: [
      ['investigationNumber', 'Investigation #'], ['investigationPhase', 'Investigation phase'],
      ['investigationTechniqueCode', 'Investigation technique', 'code'], ['impactedBatches', 'Impacted batches'],
      ['investigationSummary', 'Investigation Summary', 'html'],
      ['qrmReference', 'QRM Reference'], ['qrmOutcome', 'QRM Outcome', 'html'], ...VERIFICATION],
  },
  incident: {
    DRAFT: [...COMMON,
      ['incidentSubType', 'Sub-Type', 'code'], ['incidentType', 'Incident Type'], ['severity', 'Severity'],
      ['location', 'Location'], ['occurrenceDate', 'Occurrence Date', 'date'], ['reportedBy', 'Reported By'],
      ['injuryInvolved', 'Injury Involved', 'yn'], ['injuryDetails', 'Injury Details'],
      ['immediateAction', 'Immediate Action Taken', 'html'], ['description', 'Description', 'html']],
    PENDING_HOD: [
      ['retestingRequired', 'Retesting Required', 'yn'], ['deviationRequired', 'Deviation Required', 'yn'],
      ['investigationDetails', 'Investigation Details', 'html'], ['riskAssessment', 'Risk Assessment', 'html'],
      ['capaRequired', 'CAPA Required', 'yn'], ['linkedCapaNumber', 'Linked CAPA #']],
    PENDING_QA_REVIEW: [
      ['siteHeadRequired', 'Site Head Required', 'yn'],
      ['abnormalityRemedialAction', 'Abnormality in Proposed Remedial Action', 'html'],
      ['spawnedDeviationNumber', 'Deviation raised']],
    PENDING_SITE_HEAD: [['comments', 'Comments / Concurrence', 'html']],
    PENDING_VERIFICATION: [['verificationNarrative', 'Verification Narrative', 'html'], ...VERIFICATION],
  },
  marketComplaint: {
    DRAFT: [...COMMON,
      ['complaintOrigin', 'Complaint Origin', 'code'], ['parentComplaintNumber', 'Parent complaint'],
      ['complaintSubject', 'Subject'], ['complaintSource', 'Source'], ['complaintCategory', 'Category'],
      ['receivedDate', 'Received Date', 'date'], ['customerName', 'Customer / Vendor / Client Name'],
      ['customerCountry', 'Country'], ['productName', 'Product Name'], ['batchNumber', 'Batch Number'],
      ['reportableToAuthority', 'Reportable to Authority', 'yn'], ['authorityReportDue', 'Report to the authority by', 'date'], ['sampleReturned', 'Sample Returned', 'yn'],
      ['description', 'Detailed reason for the complaint', 'html']],
    PENDING_INVESTIGATION: [
      ['impactAssessment', 'Impact Assessment', 'html'], ['investigationFindings', 'Investigation Findings', 'html'],
      ['capaRequired', 'CAPA Required', 'yn'], ['capaReference', 'Linked CAPA #']],
    PENDING_HEAD_QA: [
      ['customerResponse', 'Customer Response / Feedback', 'html'], ['customerSatisfied', 'Customer Satisfied', 'yn'],
      ['resolutionDetails', 'Resolution Details', 'html']],
  },
  changeControl: {
    DRAFT: [['title', 'Change Control Title'], ...COMMON.slice(1),
      ['changeType', 'Change Type'], ['changeCategory', 'Change Category'],
      ['temporaryPeriodDays', 'Period (days)'], ['temporaryBatchesAffected', 'Batches Affected'],
      ['productMaterial', 'Product / Material Name'], ['productMaterialCode', 'Product / Material Code'],
      ['qualitySystemName', 'Change Sought For (Quality System)'], ['ccSubtypeName', 'Quality System Subtype'],
      ['applicableMarkets', 'Applicable Markets'],
      ['customerNotificationRequired', 'Notify customer', 'yn'], ['customerNotificationEmail', 'Customer email'],
      ['regulatoryNotificationRequired', 'Notify regulatory authority', 'yn'],
      ['regulatoryNotificationAuthority', 'Regulatory authority'],
      ['changeReason', 'Reason for Change', 'html']],
    PENDING_HOD: [
      ['impactOnQualification', 'Impact on Qualification', 'yn'], ['impactOnDocumentation', 'Impact on Documentation', 'yn'],
      ['impactOnValidation', 'Impact on Validation', 'yn'], ['impactOnMaterialSource', 'Impact on Material Source', 'yn'],
      ['impactRegulatoryAspects', 'Regulatory Aspects', 'yn'], ['impactOnArtworkPack', 'Impact on Artwork / Pack', 'yn'],
      ['impactOther', 'Any Other', 'yn'], ['impactOtherComment', 'Any Other: comment', 'html'],
      ['initialRiskAssessment', 'Initial Risk Assessment', 'html'], ['initialAssessment', 'Initial Assessment', 'html']],
    QA_PHASE_1: CC_QA_1,
    QA_PHASE_2: CC_QA_2,
    PENDING_QA_REVIEW: [...CC_QA_1, ...CC_QA_2],
    PENDING_RA_REVIEW: [
      ['regulatorySubmissionRequired', 'Regulatory Assessment Required', 'yn'],
      ['regulatorySubmissionReference', 'Submission Reference / Dossier'], ['regulatorySubmissionCountry', 'Country']],
    PENDING_CUSTOMER_COMMENT: [
      ['customerRepresentative', 'Customer Representative'], ['customerComment', 'Customer Comments', 'html']],
    PENDING_VERIFICATION: [...VERIFICATION, ['verificationRegCommunication', 'Communication to Reg. Department', 'html']],
  },
};

const human = (v) => {
  const s = String(v).replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const shown = (v, type) => {
  if (v == null || v === '') return null;
  switch (type) {
    case 'yn':       return v ? 'Yes' : 'No';
    case 'date':     return formatDate(v);
    case 'datetime': return formatDateTimeAmPm(v);
    case 'code':     return human(v);
    case 'causes':   return <RootCauseNames codes={v} />;
    default:         return String(v);
  }
};
// Older texts were typed without formatting; keep their line breaks.
const asHtml = (v) => (/<[a-z]/i.test(v) ? v : String(v).replace(/\n/g, '<br>'));

/** The filled fields of one step, read only. */
export const StageFields = ({ moduleKey, stageKey, record }) => {
  const fields = STAGE_FIELDS[moduleKey]?.[stageKey] || [];
  const short = fields.filter((f) => f[2] !== 'html' && shown(record[f[0]], f[2]) != null);
  const long  = fields.filter((f) => f[2] === 'html' && record[f[0]] && stripHtmlForRequired(String(record[f[0]])));
  if (short.length + long.length === 0) return null;
  return (
    <Grid container spacing={1.2}>
      {short.map(([key, label, type]) => (
        <Grid item xs={12} sm={6} key={key}>
          <Typography variant="body2" sx={{ wordBreak: 'break-word' }}><strong>{label}:</strong> {shown(record[key], type)}</Typography>
        </Grid>
      ))}
      {long.map(([key, label]) => (
        <Grid item xs={12} key={key}>
          <Typography variant="body2" component="div"><strong>{label}:</strong></Typography>
          <SafeHtml html={asHtml(record[key])} sx={{ pl: 1, typography: 'body2' }} />
        </Grid>
      ))}
    </Grid>
  );
};

/** True when the record was at this step and left it again. */
export const leftStage = (record, status) =>
  (record?.statusHistory || []).some((h) => h.fromStatus === status);

const movesFrom = (record, status) =>
  (record?.statusHistory || []).filter((h) => h.fromStatus === status && stripHtmlForRequired(h.comment || ''));

const Remarks = ({ record, status }) => {
  const moves = movesFrom(record, status);
  if (moves.length === 0) return null;
  return (
    <Box sx={{ mt: 1.2, pt: 1, borderTop: '1px dashed', borderColor: 'divider' }}>
      <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.4, color: 'text.secondary' }}>
        REMARK / JUSTIFICATION
      </Typography>
      {moves.map((h, i) => (
        <Box key={i} sx={{ mt: i ? 1 : 0 }}>
          <SafeHtml html={h.comment} />
          {moves.length > 1 && (
            <Typography variant="caption" color="text.secondary">
              {h.changedByName || h.changedByUsername} · {formatDateTimeAmPm(h.changedAt)} · to {STATUS_LABELS[h.toStatus] || h.toStatus}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
};

/** What the asked departments answered, read only. */
export const DeptCommentsRead = ({ slug, recordId }) => {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let on = true;
    listDeptCommentsApi(slug, recordId)
      .then(({ data }) => on && setRows((data?.data || []).filter((r) => !r.voided)))
      .catch(() => on && setRows([]));
    return () => { on = false; };
  }, [slug, recordId]);
  return (
    <Stack spacing={1}>
      {rows.map((c) => (
        <Box key={c.id} sx={{ p: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={600}>{c.departmentName}</Typography>
            <Chip size="small" label={human(c.status)} color={c.status === 'COMPLETED' ? 'success' : 'warning'} />
            {c.actionRequired && <Chip size="small" color="warning" label="Action Required" />}
            {c.targetDate && <Chip size="small" variant="outlined" label={`Target ${formatDate(c.targetDate)}`} />}
            {c.doneByName && (
              <Typography variant="caption" color="text.secondary">
                by {c.doneByName}{c.doneAt ? ` · ${formatDate(c.doneAt)}` : ''}
              </Typography>
            )}
          </Stack>
          {c.comment && <SafeHtml html={c.comment} />}
        </Box>
      ))}
    </Stack>
  );
};

/** Everything a finished step holds: its fields, what the departments gave, and the signed remark. */
export const PastStage = ({ moduleKey, stage, record, currentUser }) => {
  const slug = MODULE_META[moduleKey]?.commonSlug;
  const status = stage.status || stage.key;
  return (
    <>
      <StageFields moduleKey={moduleKey} stageKey={stage.key} record={record} />
      {stage.key === 'DRAFT' && moduleKey === 'changeControl' && <Box sx={{ mt: 1.2 }}><ChangeDocument record={record} /></Box>}
      {stage.key === 'DRAFT' && record.id && (
        <Box sx={{ mt: 1.5 }}>
          <QmsLineItemsSection commonSlug={slug} recordId={record.id} readOnly hideEmpty />
        </Box>
      )}
      {stage.key === 'PENDING_DEPT_COMMENT' && <DeptCommentsRead slug={slug} recordId={record.id} />}
      {stage.key === 'PENDING_ATTACHMENTS' && (
        <QmsDepartmentAttachmentsSection commonSlug={slug} recordId={record.id}
                                         rights={record.workflow} currentUser={currentUser} />
      )}
      <Remarks record={record} status={status} />
    </>
  );
};

const FINISHED = new Set(['CLOSED', 'CANCELLED', 'REJECTED', 'REOPENED', 'DEVIATION_SPAWNED',
  'EFFECTIVENESS_PENDING', 'EFFECTIVENESS_REVIEW', 'EFFECTIVENESS_VERIFIED', 'EFFECTIVENESS_FAILED']);

/** The whole content of a record that is not being worked on: every step it went through. */
export const FinishedRecord = ({ moduleKey, record, currentUser }) => {
  if (!FINISHED.has(record?.status)) return null;
  const history = record.statusHistory || [];
  const last = (status) => [...history].reverse().find((h) => h.fromStatus === status);
  const end = [...history].reverse().find((h) => FINISHED.has(h.toStatus) && !FINISHED.has(h.fromStatus))
           || history[history.length - 1];
  const stages = getWorkflowStages(moduleKey).filter((s) => !FINISHED.has(s.key))
    .filter((s) => s.key === 'DRAFT' || leftStage(record, s.key));
  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>What was recorded</Typography>
      {stages.map((s) => (
        <StageSection key={s.key} title={s.label} state="past"
          actor={s.key === 'DRAFT' ? raiserName(record) : (last(s.key)?.changedByName || last(s.key)?.changedByUsername)}
          when={s.key === 'DRAFT' ? record.createdAt : last(s.key)?.changedAt}>
          <PastStage moduleKey={moduleKey} stage={s} record={record} currentUser={currentUser} />
        </StageSection>
      ))}
      {end && (
        <StageSection title={STATUS_LABELS[end.toStatus] || end.toStatus} state="past"
                      actor={end.changedByName || end.changedByUsername} when={end.changedAt}>
          {/* A complaint's Head QA remark is its closing remark, shown with that step already. */}
          {!stages.some((s) => s.key === end.fromStatus) && end.comment && <SafeHtml html={end.comment} />}
        </StageSection>
      )}
    </Box>
  );
};

/** Why the record is back at an earlier step, rejected, cancelled or reopened — in the words of the person who did it. */
export const ReturnReason = ({ moduleKey, record }) => {
  const history = record?.statusHistory || [];
  let at = history.length - 1;
  if (at < 0 || history[at].toStatus !== record.status) return null;
  // Rejected → draft: the reason was given one move earlier.
  if (['REJECTED', 'REOPENED'].includes(history[at].fromStatus)) at -= 1;
  const h = history[at];
  if (!h?.comment || !stripHtmlForRequired(h.comment)) return null;
  const order = getWorkflowStages(moduleKey).map((s) => s.key);
  const back = order.indexOf(h.toStatus) >= 0 && order.indexOf(h.toStatus) < order.indexOf(h.fromStatus)
    && h.fromStatus !== 'PENDING_DEPT_COMMENT';
  const word = { REJECTED: 'Rejected', CANCELLED: 'Cancelled', REOPENED: 'Reopened' }[h.toStatus] || (back && 'Sent back');
  if (!word) return null;
  return (
    <Alert severity={h.toStatus === 'REJECTED' || h.toStatus === 'CANCELLED' ? 'error' : 'warning'} sx={{ mb: 2 }}>
      <Typography variant="body2">
        <strong>{word}</strong> by {h.changedByName || h.changedByUsername} on {formatDateTimeAmPm(h.changedAt)}
        {back && ` from ${STATUS_LABELS[h.fromStatus] || h.fromStatus}`}. Reason:
      </Typography>
      <SafeHtml html={asHtml(h.comment)} />
    </Alert>
  );
};
