/**
 * The closing route of CAPA, Deviation, Incident and Change Control:
 * Initiator, HOD, QA, Head QA. The HOD and QA steps are the verification
 * stages of each record type; the steps they share are described here.
 */
const back = (target, label) => ({ kind: 'transition', target, label });

export const CLOSURE_START = {
  title: 'Closure by the Initiator',
  actor: 'Initiator',
  helper: 'Every action is done. Check that the record is complete, then start the closure.',
  fields: [],
  requiredFields: [],
  primary: 'approve',
  primaryLabel: 'Start closure',
};

export const CLOSURE_HOD = {
  title: 'HOD Closure',
  actor: 'HOD of the initiating department',
  helper: 'Confirm that the change is carried out in your department, then forward it to QA.',
  fields: [],
  requiredFields: [],
  primary: 'approve',
  primaryLabel: 'Confirm & forward to QA',
  secondary: back('PENDING_CLOSURE', 'Send back to the Initiator'),
};

export const QA_CLOSURE_REVIEW = {
  title: 'Verification Review',
  actor: 'QA Reviewer',
  helper: "Review the department's verification and the evidence, then forward the record to Head QA for final closure.",
  fields: [],
  requiredFields: [],
  primary: 'approve',
  primaryLabel: 'Approve & forward to final closure',
  secondary: back('PENDING_VERIFICATION', 'Send back for re-verification'),
};

/** @param reviewed the QA stage before it */
export const finalClosure = (label, reviewed = 'PENDING_VERIFICATION_REVIEW') => ({
  title: 'Final Closure',
  actor: 'Head of QA',
  helper: 'Review the whole record. Close it, or send it back to the stage that has to correct it.',
  fields: [],
  requiredFields: [],
  primary: 'close',
  primaryLabel: label,
  secondary: back(reviewed, 'Send back to QA'),
});
