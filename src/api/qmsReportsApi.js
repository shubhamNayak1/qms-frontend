import apiClient from './axios';

/**
 * Phase 4 Stage 9C — Log + Summary named reports per QMS module.
 * Backend: /api/v1/qms/{recordType}/reports/{log|summary}.
 *
 * recordType is the SAME backend code the grid-export endpoint
 * accepts: CAPA | DEVIATION | CHANGE_CONTROL | INCIDENT |
 * MARKET_COMPLAINT.
 *
 * All three formats share one axios call — the response is always
 * a binary blob that the caller saves via downloadBlob().
 */

const blobGet = (url, params) =>
  apiClient.get(url, { params, responseType: 'blob' });

export const exportQmsLogReportApi = (recordType, { format = 'xlsx', from, to } = {}) =>
  blobGet(`/api/v1/qms/${recordType}/reports/log`, { format, from, to });

export const exportQmsSummaryReportApi = (recordType, { format = 'pdf' } = {}) =>
  blobGet(`/api/v1/qms/${recordType}/reports/summary`, { format });

// Grid dump — Stage 6E endpoint, kept here so the Reports menu
// can offer all three in one place.
export const exportQmsGridApi = (recordType, { format = 'xlsx', scope = 'mine', status, search } = {}) =>
  blobGet(`/api/v1/qms/${recordType}/export`, { format, scope, status: status || undefined, search: search || undefined });

// Small browser-side helper: turn an axios blob response into a
// client-side download, pulling the filename from Content-Disposition
// when the server set one.
export const downloadBlob = (response, fallback) => {
  const blob = response.data;
  const cd = response.headers?.['content-disposition'] || '';
  const match = /filename="?([^"]+)"?/.exec(cd);
  const filename = match ? match[1] : fallback;
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};
