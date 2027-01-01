import apiClient from './axios';

// ── QMS Audits  /api/v1/qms-audits ────────────────────────────────────────
// GET  /           Search/list  { search, status, auditType, page, size }
export const getQmsAuditsApi     = (params)   => apiClient.get('/api/v1/qms-audits', { params });
// GET  /{id}       Single audit
export const getQmsAuditByIdApi  = (id)       => apiClient.get(`/api/v1/qms-audits/${id}`);
// POST /           Schedule new audit
export const createQmsAuditApi   = (data)     => apiClient.post('/api/v1/qms-audits', data);
// PUT  /{id}       Update details
export const updateQmsAuditApi   = (id, data) => apiClient.put(`/api/v1/qms-audits/${id}`, data);
// PATCH /{id}/start     PLANNED → IN_PROGRESS
export const startQmsAuditApi    = (id)       => apiClient.patch(`/api/v1/qms-audits/${id}/start`);
// PATCH /{id}/complete?findings=N&observations=N  → COMPLETED (auto-sets completedDate)
export const completeQmsAuditApi = (id, params) => apiClient.patch(`/api/v1/qms-audits/${id}/complete`, null, { params });
// PATCH /{id}/cancel    → CANCELLED
export const cancelQmsAuditApi   = (id)       => apiClient.patch(`/api/v1/qms-audits/${id}/cancel`);
// DELETE /{id}     Soft delete
// Audits are never deleted: they are disabled and can be enabled again.
export const disableQmsAuditApi = (id) => apiClient.patch(`/api/v1/qms-audits/${id}/disable`);
// Findings of one audit; each has an owner and a due date.
export const getAuditFindingsApi  = (auditId)       => apiClient.get(`/api/v1/qms-audits/${auditId}/findings`);
export const addAuditFindingApi   = (auditId, data) => apiClient.post(`/api/v1/qms-audits/${auditId}/findings`, data);
export const changeAuditFindingApi = (id, data)     => apiClient.put(`/api/v1/qms-audits/findings/${id}`, data);
export const closeAuditFindingApi = (id, text)      => apiClient.post(`/api/v1/qms-audits/findings/${id}/close`, { text });
export const voidAuditFindingApi  = (id, text)      => apiClient.post(`/api/v1/qms-audits/findings/${id}/void`, { text });
export const raiseCapaForFindingApi = (id)          => apiClient.post(`/api/v1/qms-audits/findings/${id}/capa`);
// Checklist, files and report of one audit
export const getAuditChecklistApi = (auditId)      => apiClient.get(`/api/v1/qms-audits/${auditId}/checklist`);
export const addAuditQuestionsApi = (auditId, data) => apiClient.post(`/api/v1/qms-audits/${auditId}/checklist`, data, { esignMeaning: 'Add audit checklist questions' });
export const answerAuditQuestionApi = (id, data)   => apiClient.put(`/api/v1/qms-audits/checklist/${id}`, data, { esignMeaning: 'Answer audit checklist question' });
export const takeOffAuditQuestionApi = (id, text)  => apiClient.post(`/api/v1/qms-audits/checklist/${id}/take-off`, { text }, { esignMeaning: 'Take off audit checklist question' });
export const getAuditFilesApi = (auditId)          => apiClient.get(`/api/v1/qms-audits/${auditId}/files`);
export const addAuditFileApi = (auditId, file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post(`/api/v1/qms-audits/${auditId}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, esignMeaning: `Add file: ${file.name}` });
};
export const getAuditFileApi = (auditId, fileId)   => apiClient.get(`/api/v1/qms-audits/${auditId}/files/${fileId}`, { responseType: 'blob' });
export const getAuditReportApi = (auditId)         => apiClient.get(`/api/v1/qms-audits/${auditId}/report.pdf`, { responseType: 'blob' });
export const enableQmsAuditApi  = (id) => apiClient.patch(`/api/v1/qms-audits/${id}/enable`);

// ── Audit Trail  /api/v1/audit/logs ───────────────────────────────────────
// AuditSearchRequest: { userId, username, action, module, entityType, entityId,
//   outcome, ipAddress, from, to, page (default 0), size (default 50, max 200) }
export const searchAuditLogsApi = (params) =>
  apiClient.get('/api/v1/audit/logs', { params });

// Sign-off of audit trail reviews: { from*, to*, module, action, username, result* (NO_FINDINGS | FINDINGS), remark* }
export const getTrailReviewsApi = () => apiClient.get('/api/v1/audit/reviews');
export const signTrailReviewApi = (data) =>
  apiClient.post('/api/v1/audit/reviews', data, { esignMeaning: 'I reviewed the audit trail', esignRecordRef: `${data.from} to ${data.to}` });

export const getAuditLogByIdApi = (id) =>
  apiClient.get(`/api/v1/audit/logs/${id}`);

export const getAuditStatsApi = (since) =>
  apiClient.get('/api/v1/audit/stats', { params: { since } });

export const getSessionTrailApi = (sessionId) =>
  apiClient.get(`/api/v1/audit/session/${sessionId}`);

export const getEntityHistoryApi = (entityType, entityId) =>
  apiClient.get(`/api/v1/audit/entity/${entityType}/${entityId}`);

export const getRecentLoginsApi = (userId, params) =>
  apiClient.get(`/api/v1/audit/users/${userId}/recent-logins`, { params });

// CSV export of the filtered audit view (21 CFR 11.10(e) inspection-ready).
// Returns a Blob the caller saves via URL.createObjectURL.
export const exportAuditCsvApi = (params) =>
  apiClient.get('/api/v1/audit/logs/export.csv', {
    params,
    responseType: 'blob',
  });

// ManualAuditRequest: { action*, module*, entityType, entityId, description,
//   oldValue, newValue, outcome, correlationId }
export const submitManualAuditApi = (data) =>
  apiClient.post('/api/v1/audit/logs/manual', data);

// ── Per-record change log (Stage 15A Batch-9) ────────────────────────────
// Field-level diff feed for one record. Backend returns RecordChangeLog[]
// with fieldKey / fieldLabel / oldValue / newValue / changedByName /
// changedAt / reason, newest first. recordType is uppercase (CAPA /
// DEVIATION / CHANGE_CONTROL / INCIDENT / MARKET_COMPLAINT).
export const getRecordChangeLogApi = (recordType, recordId) =>
  apiClient.get(`/api/v1/audit/record/${recordType}/${recordId}`);
