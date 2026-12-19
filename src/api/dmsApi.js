import apiClient from './axios';

// ── Inline images (R.2) ────────────────────────────────────────────────────
// Posts a single File blob as multipart; returns { url, key } the Quill
// editor embeds in <img src="…">. Used by RichTextField's default image
// handler so stored HTML carries URLs instead of base64 payloads.
export const uploadInlineImageApi = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post('/api/v1/dms/inline-images', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// ── Search & Read ──────────────────────────────────────────────────────────
// GET params: status, category, department, ownerId, search, page, size
export const getDocumentsApi = (params) =>
  apiClient.get('/api/v1/dms/documents', { params });

export const getDocumentByIdApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}`);

// GET /number/{docNumber}/current — latest effective version
export const getCurrentVersionApi = (docNumber) =>
  apiClient.get(`/api/v1/dms/documents/number/${docNumber}/current`);

// GET /number/{docNumber}/versions — full version chain, newest-first
export const getDocumentVersionsApi = (docNumber) =>
  apiClient.get(`/api/v1/dms/documents/number/${docNumber}/versions`);

// GET /{id}/approvals
export const getDocumentApprovalsApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}/approvals`);

// GET /stats
export const getDocumentStatsApi = () =>
  apiClient.get('/api/v1/dms/documents/stats');

// ── Upload ─────────────────────────────────────────────────────────────────
// POST / — multipart: file + metadata (JSON Blob)
// UploadRequest: { title*, category*, description, department, tags[],
//   accessLevel, effectiveDate, expiryDate, reviewDate,
//   changeSummary, isControlled, ownerId }
export const uploadDocumentApi = (formData) =>
  apiClient.post('/api/v1/dms/documents', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// POST /{id}/new-version — multipart same shape
export const uploadNewVersionApi = (id, formData) =>
  apiClient.post(`/api/v1/dms/documents/${id}/new-version`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// ── Workflow ───────────────────────────────────────────────────────────────
// POST /{id}/submit?comments=   DRAFT → UNDER_REVIEW
export const submitDocumentApi = (id, comments) =>
  apiClient.post(`/api/v1/dms/documents/${id}/submit`, null, {
    params: comments ? { comments } : undefined,
  });

// POST /{id}/approve   → APPROVED (if quorum met)
export const approveDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/approve`, data);

// POST /{id}/reject    → REJECTED
export const rejectDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/reject`, data);

// POST /{id}/publish   APPROVED → EFFECTIVE  { effectiveDate }
export const publishDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/publish`, data);

// POST /{id}/obsolete  EFFECTIVE → OBSOLETE  { reason* }
export const obsoleteDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/obsolete`, data);

// POST /{id}/withdraw  DRAFT/UNDER_REVIEW → WITHDRAWN
export const withdrawDocumentApi = (id) =>
  apiClient.post(`/api/v1/dms/documents/${id}/withdraw`);

// ── Download & Acknowledgement ─────────────────────────────────────────────
// GET /{id}/download
//   Local  → binary blob in response body
//   S3     → response header X-Download-URL contains pre-signed URL
export const downloadDocumentApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}/download`, { responseType: 'blob' });

/**
 * Save the file from a downloadDocumentApi response.
 *   S3:    follow the pre-signed link. S3 answers with
 *          Content-Disposition: attachment, so the browser downloads the
 *          file and stays on this page (no popup to be blocked).
 *   Local: save the response body.
 * Throws if there is neither a link nor any bytes, rather than saving an
 * empty file.
 */
export const saveDocumentDownload = (res, fallbackName) => {
  const s3Url = res.headers?.['x-download-url'];
  const a = document.createElement('a');
  if (s3Url) {
    a.href = s3Url;
  } else {
    if (!res.data || res.data.size === 0) throw new Error('The server returned an empty file.');
    a.href = URL.createObjectURL(res.data);
    a.download = fallbackName;
  }
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (!s3Url) setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return !!s3Url;
};

// POST /downloads/{logId}/acknowledge — required for controlled docs
export const acknowledgeDocumentApi = (downloadLogId) =>
  apiClient.post(`/api/v1/dms/documents/downloads/${downloadLogId}/acknowledge`);

// ── Delete (SUPER_ADMIN only) ──────────────────────────────────────────────
export const deleteDocumentApi = (id) =>
  apiClient.delete(`/api/v1/dms/documents/${id}`);
