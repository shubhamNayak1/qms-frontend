import apiClient from './axios';

// Filter bundles for the QMS list pages. moduleKey must be one of
//   capa / deviation / incident / changeControl / marketComplaint.

export const listSavedViewsApi = (moduleKey) =>
  apiClient.get('/api/v1/qms/saved-views', { params: { module: moduleKey } });

export const createSavedViewApi = (data) =>
  apiClient.post('/api/v1/qms/saved-views', data);

export const updateSavedViewApi = (id, data) =>
  apiClient.put(`/api/v1/qms/saved-views/${id}`, data);

export const setSavedViewDefaultApi = (id) =>
  apiClient.patch(`/api/v1/qms/saved-views/${id}/default`);

// Saved views are never deleted: they are disabled and can be enabled again.
export const disableSavedViewApi = (id) => apiClient.patch(`/api/v1/qms/saved-views/${id}/disable`);
export const enableSavedViewApi  = (id) => apiClient.patch(`/api/v1/qms/saved-views/${id}/enable`);
