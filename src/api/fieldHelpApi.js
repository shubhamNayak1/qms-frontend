import apiClient from './axios';

/**
 * Phase 4 Stage 9F — Admin-editable field help text.
 * Backend: /api/v1/admin/field-help, /api/v1/field-help/{module}.
 */

export const listFieldHelpApi  = () => apiClient.get('/api/v1/admin/field-help');
export const saveFieldHelpApi  = (body) => apiClient.post('/api/v1/admin/field-help', body);
export const deleteFieldHelpApi = (id) => apiClient.delete(`/api/v1/admin/field-help/${id}`);

export const getFieldHelpForModuleApi = (module) =>
  apiClient.get(`/api/v1/field-help/${module}`);
