import apiClient from './axios';

/**
 * Phase 4 Stage 9E — Bulk XLSX importer per QMS module.
 * Backend: /api/v1/qms/{recordType}/import.
 *
 * recordType: CAPA | DEVIATION | INCIDENT | MARKET_COMPLAINT |
 *             CHANGE_CONTROL. OOS is not yet supported server-side.
 */

export const uploadQmsImportApi = (recordType, file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post(`/api/v1/qms/${recordType}/import`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const downloadQmsImportTemplateApi = (recordType) =>
  apiClient.get(`/api/v1/qms/${recordType}/import/template.xlsx`, {
    responseType: 'blob',
  });
