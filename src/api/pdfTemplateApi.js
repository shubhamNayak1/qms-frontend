import apiClient from './axios';

/**
 * Phase 4 Stage 9G — Admin-editable PDF templates.
 * Backend: /api/v1/admin/pdf-templates.
 */

export const listPdfTemplatesApi    = () => apiClient.get('/api/v1/admin/pdf-templates');
export const resolvePdfTemplateApi  = (module) => apiClient.get(`/api/v1/admin/pdf-templates/${module}`);
export const savePdfTemplateApi     = (body) => apiClient.post('/api/v1/admin/pdf-templates', body);
export const deletePdfTemplateApi   = (id) => apiClient.delete(`/api/v1/admin/pdf-templates/${id}`);
export const listPdfAreasApi        = () => apiClient.get('/api/v1/admin/pdf-templates/areas');
// Returns a PDF built from the posted (unsaved) settings.
export const samplePdfTemplateApi   = (body) =>
  apiClient.post('/api/v1/admin/pdf-templates/sample', body, { responseType: 'blob' });
