import apiClient from './axios';

/**
 * Phase 4 Stage 9H — ERP connectors.
 * Backend: /api/v1/admin/erp-connectors.
 *
 * NOTE: credentialRef is a REFERENCE (an env var name) only — the
 * actual secret value stays in Render's secrets UI and is NEVER
 * surfaced via the API or stored client-side.
 */

export const listErpConnectorsApi   = () => apiClient.get('/api/v1/admin/erp-connectors');
export const saveErpConnectorApi    = (body) => apiClient.post('/api/v1/admin/erp-connectors', body);
export const deleteErpConnectorApi  = (id) => apiClient.delete(`/api/v1/admin/erp-connectors/${id}`);
export const pingErpConnectorApi    = (id) => apiClient.post(`/api/v1/admin/erp-connectors/${id}/ping`);
export const fetchErpMaterialApi    = (id, code) =>
  apiClient.get(`/api/v1/admin/erp-connectors/${id}/material/${encodeURIComponent(code)}`);
export const fetchErpBatchApi       = (id, batchId) =>
  apiClient.get(`/api/v1/admin/erp-connectors/${id}/batch/${encodeURIComponent(batchId)}`);
