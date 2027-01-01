// ── Status ────────────────────────────────────────────────────────────────────
export const STATUS_COLORS = {
  DRAFT:                    'default',
  PENDING_HOD:              'warning',
  PENDING_QA_REVIEW:        'info',
  PENDING_DEPT_COMMENT:     'warning',
  PENDING_RA_REVIEW:        'secondary',
  PENDING_SITE_HEAD:        'primary',
  PENDING_CUSTOMER_COMMENT: 'info',
  PENDING_HEAD_QA:          'warning',
  PENDING_INVESTIGATION:    'error',
  PENDING_ATTACHMENTS:      'warning',
  PENDING_VERIFICATION:     'info',
  PENDING_CLOSURE:          'warning',
  PENDING_CLOSURE_HOD:      'warning',
  PENDING_FINAL_CLOSURE:    'warning',
  REJECTED:                 'error',
  CLOSED:                   'success',
  CANCELLED:                'default',
  REOPENED:                 'warning',
};

// Same wording as StatusChip so lists, chips and dialogs agree.
export { STATUS_TEXT as STATUS_LABELS } from '../../components/StatusChip';

// ── Priority ──────────────────────────────────────────────────────────────────
export const PRIORITY_COLORS = {
  CRITICAL: 'error',
  HIGH:     'warning',
  MEDIUM:   'info',
  LOW:      'default',
};

// ── Module meta ───────────────────────────────────────────────────────────────
// moduleKey must match TABS key and the per-module API path segment.
// commonSlug is the kebab-case enum used by the cross-module
// /api/v1/qms/{recordType}/* endpoints (line items, dept comments, extension).
export const MODULE_META = {
  capa: {
    label:        'CAPA',
    endpoint:     'capa',
    commonSlug:   'capa',
    recordPrefix: 'CAPA',
    numberField:  'recordNumber',
    addLabel:     'Create CAPA',
  },
  deviation: {
    label:        'Deviation',
    endpoint:     'deviations',
    commonSlug:   'deviation',
    recordPrefix: 'DEV',
    numberField:  'recordNumber',
    addLabel:     'Report Deviation',
  },
  incident: {
    label:        'Incident',
    endpoint:     'incidents',
    commonSlug:   'incident',
    recordPrefix: 'INC',
    numberField:  'recordNumber',
    addLabel:     'Report Incident',
  },
  marketComplaint: {
    label:        'Market Complaint',
    endpoint:     'complaints',
    commonSlug:   'market-complaint',
    recordPrefix: 'MAC',
    numberField:  'recordNumber',
    addLabel:     'Log Complaint',
  },
  changeControl: {
    label:        'Change Control',
    endpoint:     'change-controls',
    commonSlug:   'change-control',
    recordPrefix: 'CC',
    numberField:  'recordNumber',
    addLabel:     'Initiate Change',
  },
};

// ── Workflow helpers ──────────────────────────────────────────────────────────
// Transitions that are "optional branch" routes (not canonical forward)
export const BRANCH_TRANSITIONS   = new Set(['PENDING_SITE_HEAD', 'PENDING_CUSTOMER_COMMENT']);
// Transitions that are "destructive" (shown as danger buttons)
export const DANGER_TRANSITIONS   = new Set(['REJECTED', 'CANCELLED']);

// ── Per-module workflow stages ────────────────────────────────────────────────
// The canonical happy-path stages each module walks through. Used by
// <WorkflowStageStepper /> to show "where am I in the pipeline".
//
// Each stage has:
//   key       : QmsStatus (matches backend)
//   label     : short human label (fits in a stepper)
//   actor     : who acts at this stage (UX hint)
//   optional  : true if this stage is conditional / branch
export const WORKFLOW_STAGES = {
  // Kept in step with each module's StagePanel stage list so the stepper
  // and the stage cards always name the same steps.
  capa: [
    { key: 'DRAFT',                       label: 'Initiation',          actor: 'Initiator' },
    { key: 'PENDING_REVIEW',              label: 'Peer Review',         actor: 'Dept Reviewer' },
    { key: 'PENDING_HOD',                 label: 'HOD Assessment',      actor: 'Dept HOD' },
    { key: 'PENDING_QA_REVIEW',           label: 'QA Evaluation',       actor: 'QA Reviewer' },
    { key: 'PENDING_DEPT_COMMENT',        label: 'Dept Comments',       actor: 'Invited HODs',  optional: true },
    { key: 'PENDING_SITE_HEAD',           label: 'Site Head',           actor: 'Site Head',     optional: true, flag: 'siteHeadRequired' },
    { key: 'PENDING_HEAD_QA',             label: 'Head QA Approval',    actor: 'Head QA' },
    { key: 'PENDING_ATTACHMENTS',         label: 'Dept Attachments',    actor: 'Responsible depts', optional: true },
    { key: 'PENDING_CLOSURE', label: 'Closure by Initiator', actor: 'Initiator' },
    { key: 'PENDING_VERIFICATION',        label: 'Verification',        actor: 'Dept HOD' },
    { key: 'PENDING_VERIFICATION_REVIEW', label: 'Verification Review', actor: 'QA Reviewer' },
    { key: 'PENDING_FINAL_CLOSURE', label: 'Final Closure', actor: 'Head QA' },
    { key: 'CLOSED',                      label: 'Closed',              actor: 'Head QA' },
  ],
  deviation: [
    { key: 'DRAFT',                    label: 'Initiation',        actor: 'Initiator' },
    { key: 'PENDING_REVIEW',           label: 'Peer Review',       actor: 'Dept Reviewer' },
    { key: 'PENDING_HOD',              label: 'HOD Assessment',    actor: 'Dept HOD' },
    { key: 'PENDING_QA_REVIEW',        label: 'QA Evaluation',     actor: 'QA Reviewer' },
    { key: 'PENDING_DEPT_COMMENT',     label: 'Dept Comments',     actor: 'Invited HODs',  optional: true },
    { key: 'PENDING_RA_REVIEW',        label: 'RA Evaluation',     actor: 'RA' },
    { key: 'PENDING_CUSTOMER_COMMENT', label: 'Customer Comment',  actor: 'Customer Rep',  optional: true, flag: 'customerCommentRequired' },
    { key: 'PENDING_SITE_HEAD',        label: 'Site Head',         actor: 'Site Head',     optional: true, flag: 'siteHeadRequired' },
    { key: 'PENDING_HEAD_QA',          label: 'Head QA Approval',  actor: 'Head QA' },
    { key: 'PENDING_ATTACHMENTS',      label: 'Dept Attachments',  actor: 'Responsible depts', optional: true },
    { key: 'PENDING_CLOSURE', label: 'Closure by Initiator', actor: 'Initiator' },
    { key: 'PENDING_VERIFICATION',     label: 'Investigation Summary', actor: 'Dept HOD' },
    { key: 'PENDING_VERIFICATION_REVIEW', label: 'Verification Review', actor: 'QA Reviewer' },
    { key: 'PENDING_FINAL_CLOSURE', label: 'Final Closure', actor: 'Head QA' },
    { key: 'CLOSED',                   label: 'Closed',            actor: 'Head QA' },
  ],
  incident: [
    { key: 'DRAFT',                label: 'Initiation',        actor: 'Initiator' },
    { key: 'PENDING_REVIEW',       label: 'Peer Review',       actor: 'Dept Reviewer' },
    { key: 'PENDING_HOD',          label: 'HOD Assessment',    actor: 'Dept HOD' },
    { key: 'PENDING_QA_REVIEW',    label: 'QA Evaluation',     actor: 'QA Reviewer' },
    { key: 'PENDING_DEPT_COMMENT', label: 'Dept Comments',     actor: 'Invited HODs',  optional: true },
    { key: 'PENDING_SITE_HEAD',    label: 'Site Head',         actor: 'Site Head',     optional: true, flag: 'siteHeadRequired' },
    { key: 'PENDING_HEAD_QA',      label: 'Head QA Approval',  actor: 'Head QA' },
    { key: 'PENDING_ATTACHMENTS',  label: 'Dept Attachments',  actor: 'Responsible depts', optional: true },
    { key: 'PENDING_CLOSURE', label: 'Closure by Initiator', actor: 'Initiator' },
    { key: 'PENDING_VERIFICATION', label: 'Verification',      actor: 'Dept HOD' },
    { key: 'PENDING_VERIFICATION_REVIEW', label: 'Verification Review', actor: 'QA Reviewer' },
    { key: 'PENDING_FINAL_CLOSURE', label: 'Final Closure', actor: 'Head QA' },
    { key: 'CLOSED',               label: 'Closed',            actor: 'Head QA' },
  ],
  marketComplaint: [
    { key: 'DRAFT',                 label: 'Initiation',        actor: 'Initiator' },
    { key: 'PENDING_REVIEW',        label: 'Peer Review',       actor: 'Dept Reviewer' },
    { key: 'PENDING_HOD',           label: 'HOD Assessment',    actor: 'Dept HOD' },
    { key: 'PENDING_INVESTIGATION', label: 'QA Investigation',  actor: 'QA Reviewer' },
    { key: 'PENDING_DEPT_COMMENT',  label: 'Dept Comments',     actor: 'Invited HODs',  optional: true },
    { key: 'PENDING_HEAD_QA',       label: 'Head QA Approval',  actor: 'Head QA' },
    { key: 'CLOSED',                label: 'Closed',            actor: 'Head QA' },
  ],
  changeControl: [
    { key: 'DRAFT',                    label: 'Initiation',        actor: 'Initiator' },
    { key: 'PENDING_REVIEW',           label: 'Peer Review',       actor: 'Dept Reviewer' },
    { key: 'PENDING_HOD',              label: 'HOD Assessment',    actor: 'Dept HOD' },
    { key: 'PENDING_QA_REVIEW',        label: 'QA Evaluation',     actor: 'QA Reviewer' },
    { key: 'PENDING_DEPT_COMMENT',     label: 'Dept Comments',     actor: 'Invited HODs',  optional: true },
    { key: 'PENDING_RA_REVIEW',        label: 'RA Evaluation',     actor: 'RA' },
    { key: 'PENDING_SITE_HEAD',        label: 'Site Head',         actor: 'Site Head',     optional: true, flag: 'siteHeadRequired' },
    { key: 'PENDING_CUSTOMER_COMMENT', label: 'Customer Comment',  actor: 'Customer Rep',  optional: true, flag: 'customerCommunicationRequired' },
    { key: 'PENDING_HEAD_QA',          label: 'Head QA Approval',  actor: 'Head QA' },
    { key: 'PENDING_ATTACHMENTS',      label: 'Dept Attachments',  actor: 'Responsible depts', optional: true },
    { key: 'PENDING_CLOSURE', label: 'Closure by Initiator', actor: 'Initiator' },
    { key: 'PENDING_CLOSURE_HOD', label: 'HOD Closure', actor: 'Dept HOD' },
    { key: 'PENDING_VERIFICATION',     label: 'Verification',      actor: 'QA Reviewer' },
    { key: 'PENDING_FINAL_CLOSURE', label: 'Final Closure', actor: 'Head QA' },
    { key: 'CLOSED',                   label: 'Closed',            actor: 'Head QA' },
  ],
};

/** Returns the WORKFLOW_STAGES list for a moduleKey, or [] if unknown. */
export const getWorkflowStages = (moduleKey) => WORKFLOW_STAGES[moduleKey] || [];

/**
 * From the full allowedTransitions array, pick the canonical "forward"
 * transitions — i.e. PENDING_* states that are not optional branch states.
 */
export const getPrimaryForward = (allowed = []) =>
  allowed.filter((t) => t.startsWith('PENDING_') && !BRANCH_TRANSITIONS.has(t));

// Labels for workflow action buttons
export const ACTION_LABELS = {
  submit:   'Submit for Review',
  approve:  'Approve / Forward',
  close:    'Close Record',
  reject:   'Reject / Send Back',
  cancel:   'Cancel',
  reopen:   'Reopen',
  PENDING_SITE_HEAD:        'Route to Site Head',
  PENDING_CUSTOMER_COMMENT: 'Request Customer Comment',
};

/** Where a CAPA came from. One list for the create form and the returned draft. */
export const CAPA_SOURCES = [
  'System', 'Equipment', 'Other',
  'Audit', 'Customer', 'Internal', 'Regulatory', 'Incident',
  'Deviation', 'Change Control', 'Market Complaint', 'OOS', 'OOT',
];

// Who decides a target-date extension (server: TargetDateExtensionService). Shown in the overdue banners.
export const EXTENSION_APPROVERS_NOTE = 'The first extension is decided by the department HOD or QA, later ones by the Site Head.';

// Files a QMS record takes, up to 10 MB each. Keep in step with ALLOWED in the server's QmsRecordAttachmentController.
export const ATTACHMENT_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.gif,.bmp';
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Why this file can't be attached, or null when it can. */
export const attachmentProblem = (file) => {
  const ext = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '';
  if (!ext || !ATTACHMENT_ACCEPT.split(',').includes(ext)) {
    return "This file type can't be attached. Use PDF, Word, Excel, CSV, text or an image (JPG, PNG, GIF, BMP).";
  }
  if (file.size === 0) return 'This file is empty.';
  if (file.size > ATTACHMENT_MAX_BYTES) {
    return 'File is larger than 10 MB. Check it into DMS first and reference its document id instead.';
  }
  return null;
};

/** Finished for good: files stay readable but none can be added. A CAPA in its effectiveness phase still takes evidence. */
export const takesNoMoreFiles = (status) =>
  ['CLOSED', 'CANCELLED', 'DEVIATION_SPAWNED', 'EFFECTIVENESS_VERIFIED', 'EFFECTIVENESS_FAILED'].includes(status);
