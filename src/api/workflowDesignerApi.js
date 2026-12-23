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

// The server fills the new draft with a copy of the live workflow.
export const createWorkflowDraftApi = (body) =>
  apiClient.post('/api/v1/admin/workflows/drafts', body);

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

export const saveTransitionApi = (definitionId, body) =>
  apiClient.post(`/api/v1/admin/workflows/${definitionId}/transitions`, body);

// The form of every step in a version: { STATUS: [{ key, label, locked, canRequire, visible, required }] }.
export const workflowFieldsApi = (id) => apiClient.get(`/api/v1/admin/workflows/${id}/fields`);
export const saveWorkflowFieldApi = (id, body) => apiClient.put(`/api/v1/admin/workflows/${id}/fields`, body);

// Transitions are never deleted: they are disabled and can be enabled again.
export const disableTransitionApi = (transitionId) => apiClient.patch(`/api/v1/admin/workflows/transitions/${transitionId}/disable`);
export const enableTransitionApi  = (transitionId) => apiClient.patch(`/api/v1/admin/workflows/transitions/${transitionId}/enable`);

export const effectiveRuleApi = (recordType, fromStatus) =>
  apiClient.get(`/api/v1/admin/workflows/effective/${recordType}/${fromStatus}`);
