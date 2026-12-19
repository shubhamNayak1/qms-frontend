import apiClient from './axios';

/**
 * Phase 4 Stage 11 — Custom report builder.
 *
 * The user composes a report over bi_qms_records by picking columns,
 * chaining filters (field × operator × value), choosing sort + row
 * limit, and giving it a name. The backend compiles the spec against
 * a strict allow-list of columns and operators before any SQL is
 * built — nothing from the spec is ever string-concatenated into SQL.
 */

export const getCustomReportFieldsApi = () =>
  apiClient.get('/api/v1/reports/custom/fields');

export const listCustomReportsApi = () =>
  apiClient.get('/api/v1/reports/custom');

export const getCustomReportApi = (id) =>
  apiClient.get(`/api/v1/reports/custom/${id}`);

export const createCustomReportApi = (payload) =>
  apiClient.post('/api/v1/reports/custom', payload);

export const updateCustomReportApi = (id, payload) =>
  apiClient.put(`/api/v1/reports/custom/${id}`, payload);

// Reports are never deleted: they are disabled and can be enabled again.
export const disableCustomReportApi = (id) => apiClient.patch(`/api/v1/reports/custom/${id}/disable`);
export const enableCustomReportApi  = (id) => apiClient.patch(`/api/v1/reports/custom/${id}/enable`);

export const previewCustomReportApi = (spec, limit = 50) =>
  apiClient.post('/api/v1/reports/custom/preview', spec, { params: { limit } });

export const downloadCustomReportApi = (id, format = 'XLSX') =>
  apiClient.get(`/api/v1/reports/custom/${id}/download`, {
    params: { format },
    responseType: 'blob',
  });
