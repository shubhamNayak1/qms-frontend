import apiClient from './axios';

/**
 * Phase 4 Stage 7O — Compliance (Retention / DSAR / ALCOA+) API wrappers.
 * Groups three related controllers behind one module so the Admin
 * screens don't each pull their own file.
 */

// ── Retention Policy — /api/v1/admin/retention ───────────────────────
export const listRetentionPoliciesApi = () =>
  apiClient.get('/api/v1/admin/retention/policies');
export const saveRetentionPolicyApi   = (body) =>
  apiClient.post('/api/v1/admin/retention/policies', body);
export const retentionLogApi          = () =>
  apiClient.get('/api/v1/admin/retention/log');
export const runRetentionSweepApi     = () =>
  apiClient.post('/api/v1/admin/retention/run-now');

// ── DSAR — /api/v1/admin/dsar ────────────────────────────────────────
export const listDsarApi      = () => apiClient.get('/api/v1/admin/dsar');
export const getDsarApi       = (id) => apiClient.get(`/api/v1/admin/dsar/${id}`);
export const createDsarApi    = (body) =>
  apiClient.post('/api/v1/admin/dsar', body);
export const triageDsarApi    = (id, body) =>
  apiClient.post(`/api/v1/admin/dsar/${id}/triage`, body);
export const rejectDsarApi    = (id, decisionNotes) =>
  apiClient.post(`/api/v1/admin/dsar/${id}/reject`, { decisionNotes });
// Returns a ZIP; axios needs responseType:'blob' so the browser can download it.
export const fulfillDsarAccessApi = (id) =>
  apiClient.post(`/api/v1/admin/dsar/${id}/fulfill-access`, null, {
    responseType: 'blob',
  });

// ── ALCOA+ — /api/v1/admin/alcoa ─────────────────────────────────────
export const listAlcoaRunsApi    = () => apiClient.get('/api/v1/admin/alcoa/runs');
export const getAlcoaRunApi      = (id) => apiClient.get(`/api/v1/admin/alcoa/runs/${id}`);
export const listAlcoaFindingsApi = (id) =>
  apiClient.get(`/api/v1/admin/alcoa/runs/${id}/findings`);
export const runAlcoaNowApi      = () =>
  apiClient.post('/api/v1/admin/alcoa/run-now');
