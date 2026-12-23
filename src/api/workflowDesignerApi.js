import apiClient from './axios';

/**
 * Phase 4 Stage 9D — Admin workflow designer.
 * Backend: /api/v1/admin/workflows.
 *
 * recordType is the SCREAMING_SNAKE code the QMS modules use:
 *   CAPA | DEVIATION | INCIDENT | MARKET_COMPLAINT | CHANGE_CONTROL
 *
 * Activate requires a Part-11 e-sign (password + reason); every
 * other mutation is gated behind SUPER_ADMIN on the server.
 */

export const listWorkflowsApi    = () => apiClient.get('/api/v1/admin/workflows');
export const getWorkflowApi      = (id) => apiClient.get(`/api/v1/admin/workflows/${id}`);
export const activeWorkflowApi   = (recordType) =>
  apiClient.get(`/api/v1/admin/workflows/active/${recordType}`);

// The live workflow (active version or built-in flow): every stage with its moves.
export const currentWorkflowApi  = (recordType) =>
  apiClient.get(`/api/v1/admin/workflows/current/${recordType}`);

// One save for everything changed in the designer: { id?, recordType, name, narrative, moves, fields }.
// Without an id the server creates the next version first. All changes are saved, or none.
export const saveWorkflowDraftApi = (body) =>
  apiClient.post('/api/v1/admin/workflows/drafts', body, { esignMeaning: 'Save workflow draft' });

export const activateWorkflowApi = (id, signaturePassword, reason) =>
  apiClient.post(`/api/v1/admin/workflows/${id}/activate`, null, {
    params: { signaturePassword, reason },
  });

// Switches the active version off (it stays in the list) so the built-in flow applies again.
export const useBuiltInWorkflowApi = (recordType, signaturePassword, reason) =>
  apiClient.post(`/api/v1/admin/workflows/current/${recordType}/use-built-in`, null, {
    params: { signaturePassword, reason },
  });

export const listTransitionsApi = (id) =>
  apiClient.get(`/api/v1/admin/workflows/${id}/transitions`);

// The form of every step in a version: { STATUS: [{ key, label, locked, canRequire, visible, required }] }.
export const workflowFieldsApi = (id) => apiClient.get(`/api/v1/admin/workflows/${id}/fields`);

export const effectiveRuleApi = (recordType, fromStatus) =>
  apiClient.get(`/api/v1/admin/workflows/effective/${recordType}/${fromStatus}`);
