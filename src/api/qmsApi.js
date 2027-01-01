import apiClient from './axios';
import { requestESignature } from '../components/ESignProvider';
import { takeSignedPassword } from './esignSession';

// ── Workflow actions ──────────────────────────────────────────────────────
// Every workflow action is e-signed (21 CFR Part 11) and carries its remark
// in the JSON body (not the URL). Callers that already collected the
// password pass it as `sig.signaturePassword`; otherwise the global
// e-signature prompt opens here.
const ACTION_MEANING = {
  submit: 'Submit for review', approve: 'Approve / forward', reject: 'Reject',
  close: 'Close record', cancel: 'Cancel record', reopen: 'Reopen record',
};
const ensureSignature = async (sig, meaning) => {
  if (sig?.signaturePassword) return sig.signaturePassword;
  // Already signed for the save that belongs to this same click.
  const signed = takeSignedPassword();
  if (signed) return signed;
  return requestESignature({ meaning });
};
const workflowAction = (base, action) => async (id, comment, sig) => {
  const signaturePassword = await ensureSignature(sig, ACTION_MEANING[action]);
  return apiClient.post(`${base}/${id}/${action}`, {
    comment,
    signaturePassword,
    signatureMeaning: sig?.signatureMeaning,
  });
};
const workflowTransition = (base) => async (id, data = {}) => {
  const signaturePassword = await ensureSignature(data,
    data.targetStatus ? `Move record to ${String(data.targetStatus).replace(/_/g, ' ').toLowerCase()}` : 'Workflow transition');
  return apiClient.post(`${base}/${id}/transition`, { ...data, signaturePassword });
};


// The printable record as a PDF file, the same for all five record types.
const RECORD_PATHS = {
  capa: 'capa', deviation: 'deviations', incident: 'incidents',
  marketComplaint: 'complaints', changeControl: 'change-controls',
};
export const downloadRecordReportPdfApi = (moduleKey, id) =>
  apiClient.get(`/api/v1/qms/${RECORD_PATHS[moduleKey]}/${id}/report.pdf`, {
    responseType: 'blob',
    headers: { Accept: 'application/pdf' },
  });

// ── CAPA ──────────────────────────────────────────────────────────────────
// GET params: status, priority, assignedTo, department, source, search, page, size
export const getCapasApi = (params) =>
  apiClient.get('/api/v1/qms/capa', { params });

export const getCapaByIdApi = (id) =>
  apiClient.get(`/api/v1/qms/capa/${id}`);

// CapaRequest: { title*, priority*, description, assignedToId, department, dueDate,
//   targetCompletionDate, rootCause, correctiveAction, comments,
//   source, capaType, preventiveAction, effectivenessCheckDate, linkedDeviationNumber }
export const createCapaApi = (data) =>
  apiClient.post('/api/v1/qms/capa', data);

export const updateCapaApi = (id, data) =>
  apiClient.put(`/api/v1/qms/capa/${id}`, data);


export const submitCapaApi = workflowAction('/api/v1/qms/capa', 'submit');

export const approveCapaApi = workflowAction('/api/v1/qms/capa', 'approve');

export const rejectCapaApi = workflowAction('/api/v1/qms/capa', 'reject');

export const closeCapaApi = workflowAction('/api/v1/qms/capa', 'close');

export const cancelCapaApi = workflowAction('/api/v1/qms/capa', 'cancel');

export const reopenCapaApi = workflowAction('/api/v1/qms/capa', 'reopen');

// WorkflowRequest: { targetStatus, comment }
export const transitionCapaApi = workflowTransition('/api/v1/qms/capa');

// EffectivenessRequest: { isEffective, effectivenessResult }
export const recordEffectivenessApi = (id, data) =>
  apiClient.post(`/api/v1/qms/capa/${id}/effectiveness`, data);

// ── Deviation ─────────────────────────────────────────────────────────────
// GET params: status, priority, assignedTo, department, deviationType, search, page, size
export const getDeviationsApi = (params) =>
  apiClient.get('/api/v1/qms/deviations', { params });

export const getDeviationByIdApi = (id) =>
  apiClient.get(`/api/v1/qms/deviations/${id}`);

// DeviationRequest: { title*, priority*, description, assignedToId, department, dueDate,
//   targetCompletionDate, rootCause, correctiveAction, comments,
//   deviationType, productBatch, processArea, impactAssessment,
//   capaRequired, capaReference, regulatoryReportable }
export const createDeviationApi = (data) =>
  apiClient.post('/api/v1/qms/deviations', data);

export const updateDeviationApi = (id, data) =>
  apiClient.put(`/api/v1/qms/deviations/${id}`, data);


export const submitDeviationApi = workflowAction('/api/v1/qms/deviations', 'submit');

export const approveDeviationApi = workflowAction('/api/v1/qms/deviations', 'approve');

export const rejectDeviationApi = workflowAction('/api/v1/qms/deviations', 'reject');

export const closeDeviationApi = workflowAction('/api/v1/qms/deviations', 'close');

export const cancelDeviationApi = workflowAction('/api/v1/qms/deviations', 'cancel');

export const reopenDeviationApi = workflowAction('/api/v1/qms/deviations', 'reopen');

export const transitionDeviationApi = workflowTransition('/api/v1/qms/deviations');

// ── Incident ──────────────────────────────────────────────────────────────
// GET params: status, priority, severity, incidentType, assignedTo, department, search, page, size
export const getIncidentsApi = (params) =>
  apiClient.get('/api/v1/qms/incidents', { params });

/**
 * Cross-module handoff: spawn a Deviation from this Incident.
 * Only valid on General Incidents flagged deviationRequired = true and
 * currently at PENDING_QA_REVIEW. Returns the updated Incident with
 * spawnedDeviationId / spawnedDeviationNumber populated; the Incident's
 * status flips to DEVIATION_SPAWNED.
 */
export const spawnDeviationFromIncidentApi = (id, comment) =>
  apiClient.post(`/api/v1/qms/incidents/${id}/spawn-deviation`, null, { params: { comment } });

// ── Raise a CAPA from another record ─────────────────────────────────────
// Makes a draft CAPA, linked both ways, handed to the raiser of the record.
const CAPA_SOURCES = {
  incident: 'incidents', deviation: 'deviations', changeControl: 'change-controls', marketComplaint: 'complaints',
};
export const canRaiseCapaFrom = (moduleKey) => moduleKey in CAPA_SOURCES;
export const raiseCapaFromApi = (moduleKey, id, reason) =>
  apiClient.post(`/api/v1/qms/${CAPA_SOURCES[moduleKey]}/${id}/spawn-capa`, { reason });

// A notice sent, a complaint reported, a temporary change ended, or no CAPA needed.
// type: DEVIATION | INCIDENT | MARKET_COMPLAINT | CHANGE_CONTROL; data: { date, note, outcome }
export const recordDutyApi = (type, id, key, data, meaning) =>
  apiClient.post(`/api/v1/qms/${type}/${id}/duties/${key}`, data, { esignMeaning: meaning });

// ── CAPA effectiveness-assessment endpoints (post-closure) ───────────────
export const listCapaAssessmentsApi = (capaId) =>
  apiClient.get(`/api/v1/qms/capa/${capaId}/assessments`);

// QmsCapaAssessmentRequest: { actionObserved, evidenceRef, isEffective }
export const submitCapaAssessmentApi = (rowId, data) =>
  apiClient.put(`/api/v1/qms/capa/assessments/${rowId}`, data, { esignMeaning: data.isEffective ? 'Effectiveness check: effective' : 'Effectiveness check: not effective' });

// QmsCapaAssessmentReviewRequest: { decision: ACCEPTED|REJECTED, comment }
export const reviewCapaAssessmentApi = (rowId, data) =>
  apiClient.post(`/api/v1/qms/capa/assessments/${rowId}/review`, data);

// Not effective: does the CAPA need a follow-up CAPA, and which one is it? → { needed, capaId, number, status, people }
export const getCapaFollowUpApi = (capaId) => apiClient.get(`/api/v1/qms/capa/${capaId}/follow-up`);
export const raiseCapaFollowUpApi = (capaId, data) =>
  apiClient.post(`/api/v1/qms/capa/${capaId}/follow-up`, data, { esignMeaning: 'Raise a follow-up CAPA, the CAPA was not effective' });

// ── CAPA Effectiveness-Check 12-point questionnaire (Stage 15A Batch-5) ──
// Backend scaffolding (controller, service, questions, answers) lived idle
// since Phase 4 Stage 7F / V90 — this FE now consumes it.
export const getEcQuestionsApi = () =>
  apiClient.get('/api/v1/qms/capa/ec/questions');

export const getEcAnswersApi = (assessmentId) =>
  apiClient.get('/api/v1/qms/capa/ec/answers', { params: { assessmentId } });

// CapaEcAnswerRequest: { questionCode, answer: YES|NO|N_A, remark }
export const upsertEcAnswerApi = (assessmentId, data) =>
  apiClient.post('/api/v1/qms/capa/ec/answers', data, { params: { assessmentId } });

export const isEcCompleteApi = (assessmentId) =>
  apiClient.get('/api/v1/qms/capa/ec/complete', { params: { assessmentId } });

// ── Root-cause category catalogue (Stage 15A Batch-6) ────────────────────
// 32-row canonical list grouped by 6M family; consumed by the CAPA RCA
// panel for multi-select.
export const getRootCauseCategoriesApi = () =>
  apiClient.get('/api/v1/qms/root-cause-categories');

// ── Investigation technique catalogue (Stage 15A Batch-7) ────────────────
// 10 canonical techniques (5-Why, Fishbone, FTA, FMEA, …); consumed by
// the Deviation Investigation tab.
export const getInvestigationTechniquesApi = () =>
  apiClient.get('/api/v1/qms/investigation-techniques');

// ── CFT group master (Stage 15A Batch-10) ───────────────────────────────
// Predefined CFT rosters a QA Reviewer can pick when inviting multiple
// departments at once. memberDepartmentIds is a CSV of qms_departments.id.
// Shared by CC + Deviation; same endpoint path (Phase 4 Stage 7E).
export const getCftGroupsApi = () =>
  apiClient.get('/api/v1/qms/cc/cft/groups');

export const getIncidentByIdApi = (id) =>
  apiClient.get(`/api/v1/qms/incidents/${id}`);

// IncidentRequest: { title*, priority*, description, assignedToId, department, dueDate,
//   incidentType, severity, location, occurrenceDate, reportedBy,
//   immediateAction, investigationDetails, capaReference,
//   injuryInvolved, injuryDetails }
export const createIncidentApi = (data) =>
  apiClient.post('/api/v1/qms/incidents', data);

export const updateIncidentApi = (id, data) =>
  apiClient.put(`/api/v1/qms/incidents/${id}`, data);


export const submitIncidentApi = workflowAction('/api/v1/qms/incidents', 'submit');

export const approveIncidentApi = workflowAction('/api/v1/qms/incidents', 'approve');

export const rejectIncidentApi = workflowAction('/api/v1/qms/incidents', 'reject');

export const closeIncidentApi = workflowAction('/api/v1/qms/incidents', 'close');

export const cancelIncidentApi = workflowAction('/api/v1/qms/incidents', 'cancel');

export const reopenIncidentApi = workflowAction('/api/v1/qms/incidents', 'reopen');

export const transitionIncidentApi = workflowTransition('/api/v1/qms/incidents');

// ── Market Complaint ───────────────────────────────────────────────────────
// GET params: status, priority, category, assignedTo, reportableOnly, search, page, size
export const getComplaintsApi = (params) =>
  apiClient.get('/api/v1/qms/complaints', { params });

export const getComplaintByIdApi = (id) =>
  apiClient.get(`/api/v1/qms/complaints/${id}`);

// MarketComplaintRequest: { title*, priority*, description, assignedToId, department, dueDate,
//   customerName, customerContact, customerCountry, productName, batchNumber,
//   expiryDate, complaintCategory, complaintSource, receivedDate,
//   reportableToAuthority, resolutionDetails, capaReference, sampleReturned }
export const createComplaintApi = (data) =>
  apiClient.post('/api/v1/qms/complaints', data);

export const updateComplaintApi = (id, data) =>
  apiClient.put(`/api/v1/qms/complaints/${id}`, data);


export const submitComplaintApi = workflowAction('/api/v1/qms/complaints', 'submit');

export const approveComplaintApi = workflowAction('/api/v1/qms/complaints', 'approve');

export const rejectComplaintApi = workflowAction('/api/v1/qms/complaints', 'reject');

export const closeComplaintApi = workflowAction('/api/v1/qms/complaints', 'close');

export const cancelComplaintApi = workflowAction('/api/v1/qms/complaints', 'cancel');

export const reopenComplaintApi = workflowAction('/api/v1/qms/complaints', 'reopen');

export const transitionComplaintApi = workflowTransition('/api/v1/qms/complaints');

// ── Change Control ────────────────────────────────────────────────────────
// GET params: status, priority, changeType, riskLevel, assignedTo, department, search, page, size
export const getChangeControlsApi = (params) =>
  apiClient.get('/api/v1/qms/change-controls', { params });

// Stage 15A (Batch-2) — Phase-1 CC taxonomy: Quality System × Subtype.
// Backend fixture lives in V85__cc_taxonomy.sql (6 systems × 17 subtypes).
export const getCcQualitySystemsApi = () =>
  apiClient.get('/api/v1/qms/cc/taxonomy/quality-systems');
export const getCcSubtypesApi = (qualitySystemCode) =>
  apiClient.get('/api/v1/qms/cc/taxonomy/subtypes',
    qualitySystemCode ? { params: { qualitySystemCode } } : undefined);

export const getChangeControlByIdApi = (id) =>
  apiClient.get(`/api/v1/qms/change-controls/${id}`);

// ChangeControlRequest: { title*, priority*, description, assignedToId, department, dueDate,
//   changeType, changeReason, riskLevel, riskAssessment, implementationPlan,
//   implementationDate, validationRequired, validationDetails,
//   regulatorySubmissionRequired, rollbackPlan }
export const createChangeControlApi = (data) =>
  apiClient.post('/api/v1/qms/change-controls', data);

export const updateChangeControlApi = (id, data) =>
  apiClient.put(`/api/v1/qms/change-controls/${id}`, data);


export const submitChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'submit');

export const approveChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'approve');

export const rejectChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'reject');

export const closeChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'close');

export const cancelChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'cancel');

export const reopenChangeControlApi = workflowAction('/api/v1/qms/change-controls', 'reopen');

export const transitionChangeControlApi = workflowTransition('/api/v1/qms/change-controls');

// ── QMS Dashboard ─────────────────────────────────────────────────────────
export const getQmsDashboardApi = () =>
  apiClient.get('/api/v1/qms/dashboard');

// Dashboard tile: EC assessment-cycle counts { overdue, dueIn7d, dueIn30d }
export const getEffectivenessStatsApi = () =>
  apiClient.get('/api/v1/qms/capa/effectiveness/stats');
