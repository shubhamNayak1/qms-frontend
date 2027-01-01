import apiClient from './axios';

// ── Programs ──────────────────────────────────────────────────────────────────
export const getProgramsApi      = (params)    => apiClient.get('/api/v1/lms/programs', { params });
export const getProgramByIdApi   = (id)        => apiClient.get(`/api/v1/lms/programs/${id}`);
export const getProgramByCodeApi = (code)      => apiClient.get(`/api/v1/lms/programs/code/${code}`);
export const createProgramApi    = (data)      => apiClient.post('/api/v1/lms/programs', data);
export const updateProgramApi    = (id, data)  => apiClient.put(`/api/v1/lms/programs/${id}`, data);

// Program workflow transitions
export const raiseReviewApi   = (id)         => apiClient.post(`/api/v1/lms/programs/${id}/raise-review`);
export const approveProgramApi= (id)         => apiClient.post(`/api/v1/lms/programs/${id}/approve`);
export const rejectProgramApi = (id, reason) => apiClient.post(`/api/v1/lms/programs/${id}/reject`, null, { params: { reason } });
// Opens an approved program for changes; it is reviewed again afterwards.
export const reviseProgramApi = (id, reason) => apiClient.post(`/api/v1/lms/programs/${id}/revise`, null, { params: { reason } });
export const planProgramApi   = (id)         => apiClient.post(`/api/v1/lms/programs/${id}/plan`);
export const activateProgramApi= (id)        => apiClient.post(`/api/v1/lms/programs/${id}/activate`);
export const completeProgramApi= (id)        => apiClient.post(`/api/v1/lms/programs/${id}/complete`);
export const archiveProgramApi = (id)        => apiClient.post(`/api/v1/lms/programs/${id}/archive`);

// Program contents
export const addProgramContentApi    = (id, params)            => apiClient.post(`/api/v1/lms/programs/${id}/contents`, null, { params });

// Program document links
export const getCoursesOfDocumentApi = (documentId) => apiClient.get(`/api/v1/lms/programs/of-document/${documentId}`);
export const retrainOnNewVersionApi = (id, linkId, retrain) =>
  apiClient.put(`/api/v1/lms/programs/${id}/document-links/${linkId}`, null, { params: { retrain }, esignMeaning: 'Change when a training starts again' });
export const addDocumentLinkApi    = (id, params) => apiClient.post(`/api/v1/lms/programs/${id}/document-links`, null, { params });

// ── Sessions ──────────────────────────────────────────────────────────────────
export const getProgramSessionsApi = (programId)        => apiClient.get(`/api/v1/lms/programs/${programId}/sessions`);
export const createSessionApi      = (programId, data)  => apiClient.post(`/api/v1/lms/programs/${programId}/sessions`, data);
export const getSessionByIdApi     = (sessionId)        => apiClient.get(`/api/v1/lms/sessions/${sessionId}`);
export const updateSessionApi      = (sessionId, data)  => apiClient.put(`/api/v1/lms/sessions/${sessionId}`, data);
export const cancelSessionApi      = (sessionId, reason)=> apiClient.post(`/api/v1/lms/sessions/${sessionId}/cancel`, null, { params: { reason } });
export const completeSessionApi    = (sessionId)        => apiClient.post(`/api/v1/lms/sessions/${sessionId}/complete`);
export const markAttendanceApi     = (sessionId, data)  => apiClient.post(`/api/v1/lms/sessions/${sessionId}/attendance`, data);

// ── Enrollments ───────────────────────────────────────────────────────────────
export const getEnrollmentsApi      = (params)          => apiClient.get('/api/v1/lms/enrollments', { params });
export const getMyEnrollmentsApi    = ()                => apiClient.get('/api/v1/lms/enrollments/my');
export const getEnrollmentByIdApi   = (id)              => apiClient.get(`/api/v1/lms/enrollments/${id}`);
export const enrollUserApi          = (data)            => apiClient.post('/api/v1/lms/enrollments', data);
export const bulkEnrollApi          = (data)            => apiClient.post('/api/v1/lms/enrollments/bulk', data);
export const approveAllocationApi   = (programId)       => apiClient.post(`/api/v1/lms/enrollments/programs/${programId}/approve-allocation`);
// A self-study training is started by the trainee; a class starts with the attendance.
export const startTrainingApi       = (id)              => apiClient.post(`/api/v1/lms/enrollments/${id}/start`);
export const updateProgressApi      = (id, data)        => apiClient.post(`/api/v1/lms/enrollments/${id}/progress`, data);
export const waiveEnrollmentApi     = (id, data)        => apiClient.post(`/api/v1/lms/enrollments/${id}/waive`, data);
export const cancelEnrollmentApi    = (id, reason)      => apiClient.post(`/api/v1/lms/enrollments/${id}/cancel`, null, { params: { reason } });

// ── Compliance ────────────────────────────────────────────────────────────────
export const submitComplianceApi    = (enrollmentId, data) => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/compliance/submit`, data);
export const getComplianceApi       = (enrollmentId)       => apiClient.get(`/api/v1/lms/enrollments/${enrollmentId}/compliance`);
export const reviewComplianceApi    = (enrollmentId, data) => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/compliance/review`, data);
export const hrReviewComplianceApi  = (enrollmentId, data) => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/compliance/hr-review`, data);
export const qaApproveComplianceApi = (enrollmentId, data) => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/compliance/qa-approve`, data);
export const getPendingComplianceApi= (enrollmentId)       => apiClient.get(`/api/v1/lms/enrollments/${enrollmentId}/compliance/pending`);

// ── Assessment Setup (Program-level MCQ configuration) ────────────────────────
export const getProgramAssessmentApi    = (programId)              => apiClient.get(`/api/v1/lms/programs/${programId}/assessment`);
export const updateProgramAssessmentApi = (programId, data)        => apiClient.put(`/api/v1/lms/programs/${programId}/assessment`, data);
export const addQuestionApi             = (programId, data)        => apiClient.post(`/api/v1/lms/programs/${programId}/assessment/questions`, data);
export const updateQuestionApi          = (programId, qId, data)   => apiClient.put(`/api/v1/lms/programs/${programId}/assessment/questions/${qId}`, data);
// Questions are never deleted: a disabled question is kept but not asked or scored.
export const disableQuestionApi = (programId, qId) => apiClient.patch(`/api/v1/lms/programs/${programId}/assessment/questions/${qId}/disable`);
export const enableQuestionApi  = (programId, qId) => apiClient.patch(`/api/v1/lms/programs/${programId}/assessment/questions/${qId}/enable`);

// ── Assessments (Enrollment-level exam taking) ────────────────────────────────
export const startAssessmentApi            = (enrollmentId)              => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/assessment/start`);
export const getExamQuestionsApi           = (enrollmentId)              => apiClient.get(`/api/v1/lms/enrollments/${enrollmentId}/assessment/questions`);
export const submitAssessmentApi           = (enrollmentId, data)        => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/assessment/submit`, data);
export const getAssessmentAttemptsApi      = (enrollmentId)              => apiClient.get(`/api/v1/lms/enrollments/${enrollmentId}/assessment/attempts`);
// Exams with written answers, waiting for points: { points: { questionId: n }, comments }
export const getExamsToMarkApi             = ()                          => apiClient.get('/api/v1/lms/exam-marking');
export const markExamApi                   = (attemptId, data)           => apiClient.post(`/api/v1/lms/exam-marking/${attemptId}`, data);

// ── Content Progress ──────────────────────────────────────────────────────────
export const updateContentProgressApi = (enrollmentId, data) => apiClient.post(`/api/v1/lms/enrollments/${enrollmentId}/progress`, data);

// ── TNI ───────────────────────────────────────────────────────────────────────
export const getTniByEnrollmentApi = (enrollmentId) => apiClient.get(`/api/v1/lms/tni/enrollment/${enrollmentId}`);
export const getTniByUserApi       = (userId)       => apiClient.get(`/api/v1/lms/tni/user/${userId}`);
export const updateTniApi          = (enrollmentId, data) => apiClient.put(`/api/v1/lms/tni/enrollment/${enrollmentId}`, data);

// ── Certificates ──────────────────────────────────────────────────────────────
export const getCertificatesApi            = (params)            => apiClient.get('/api/v1/lms/certificates', { params });
export const getCertificatesByUserApi      = (userId)            => apiClient.get(`/api/v1/lms/certificates/user/${userId}`);
export const getCertificateByNumberApi     = (certificateNumber) => apiClient.get(`/api/v1/lms/certificates/number/${certificateNumber}`);
export const getCertificateByEnrollmentApi = (enrollmentId)      => apiClient.get(`/api/v1/lms/certificates/enrollment/${enrollmentId}`);
export const downloadCertificateApi        = (id)                => apiClient.get(`/api/v1/lms/certificates/${id}/pdf`, { responseType: 'blob' });
export const revokeCertificateApi          = (id, reason)        => apiClient.post(`/api/v1/lms/certificates/${id}/revoke`, null, { params: { reason } });

// ── Compliance Dashboard ──────────────────────────────────────────────────────
export const getLmsComplianceDashboardApi = () => apiClient.get('/api/v1/lms/compliance/dashboard');

// Block #15 — compliance CSV export and per-user score.
export const exportLmsComplianceCsvApi = (params) =>
  apiClient.get('/api/v1/lms/compliance/export.csv', { params, responseType: 'blob' });

export const getUserComplianceScoreApi = (userId) =>
  apiClient.get(`/api/v1/lms/compliance/user/${userId}/score`);

// ── Training planning: job roles, yearly needs, calendar, trainers, classrooms ──
const PLAN = '/api/v1/lms/plan';
export const getPlanRightsApi   = ()              => apiClient.get(`${PLAN}/rights`);
export const getPlanPeopleApi   = ()              => apiClient.get(`${PLAN}/people`);
export const getJobRolesApi     = ()              => apiClient.get(`${PLAN}/job-roles`);
export const getJobRoleApi      = (id)            => apiClient.get(`${PLAN}/job-roles/${id}`);
export const saveJobRoleApi     = (id, data)      => (id
  ? apiClient.put(`${PLAN}/job-roles/${id}`, data, { esignMeaning: `Change job role: ${data.title}` })
  : apiClient.post(`${PLAN}/job-roles`, data, { esignMeaning: `New job role: ${data.title}` }));
export const assignJobRoleApi   = (id)            => apiClient.post(`${PLAN}/job-roles/${id}/assign`, null, { esignMeaning: 'Assign the missing training' });
export const getNeedsApi        = (year)          => apiClient.get(`${PLAN}/needs`, { params: { year } });
export const addNeedsApi        = (data)          => apiClient.post(`${PLAN}/needs`, data, { esignMeaning: 'Add yearly training need' });
export const decideNeedApi      = (id, approve, note) => apiClient.post(`${PLAN}/needs/${id}/decision`, { approve, note }, { esignMeaning: approve ? 'Approve training need' : 'Decline training need' });
export const getTrainersApi     = (programId)     => apiClient.get(`${PLAN}/trainers`, { params: { programId } });
export const saveTrainerApi     = (id, data)      => (id
  ? apiClient.put(`${PLAN}/trainers/${id}`, data, { esignMeaning: 'Change qualified trainer' })
  : apiClient.post(`${PLAN}/trainers`, data, { esignMeaning: 'Add qualified trainer' }));
export const recordCoachingApi  = (enrollmentId, note) => apiClient.post(`${PLAN}/enrollments/${enrollmentId}/coached`, { note }, { esignMeaning: 'One-to-one session held' });
export const downloadTrainingRecordApi = (userId) => apiClient.get(`${PLAN}/records/${userId}/pdf`, { responseType: 'blob' });
// Practical checks of on-the-job training; the list also has inductions that wait for HR or QA
export const getChecksApi       = ()              => apiClient.get(`${PLAN}/checks`);
export const askPracticalCheckApi = (enrollmentId) => apiClient.post(`${PLAN}/enrollments/${enrollmentId}/ask-check`, null, { esignMeaning: 'Ready for the practical check' });
export const recordPracticalCheckApi = (enrollmentId, data, row) => apiClient.post(`${PLAN}/enrollments/${enrollmentId}/checks`, data,
  { esignMeaning: data.passed ? 'Practical check: can do the work' : 'Practical check: more practice needed', esignRecordRef: `${row.programCode}, ${row.userName}` });
// Training from outside or from before this system
export const getEarlierTrainingsApi = ()          => apiClient.get(`${PLAN}/earlier`);
export const addEarlierTrainingApi = (data, file) => {
  const fd = new FormData();
  fd.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  if (file) fd.append('file', file);
  return apiClient.post(`${PLAN}/earlier`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, esignMeaning: 'Add earlier or outside training' });
};
export const decideEarlierTrainingApi = (id, accept, note) => apiClient.post(`${PLAN}/earlier/${id}/decision`, { accept, note }, { esignMeaning: accept ? 'Accept earlier or outside training' : 'Refuse earlier or outside training' });
export const getEarlierFileApi  = (id, fileId)    => apiClient.get(`${PLAN}/earlier/${id}/files/${fileId}`, { responseType: 'blob' });
export const getClassroomsApi   = (activeOnly = true) => apiClient.get('/api/v1/lms/classrooms', { params: { activeOnly } });
export const saveClassroomApi   = (id, data)      => (id
  ? apiClient.put(`/api/v1/lms/classrooms/${id}`, data, { esignMeaning: `Change classroom: ${data.name}` })
  : apiClient.post('/api/v1/lms/classrooms', data, { esignMeaning: `New classroom: ${data.name}` }));
export const getTrainingMonthApi = (year, month)  => apiClient.get('/api/v1/lms/calendar/month', { params: { year, month } });
