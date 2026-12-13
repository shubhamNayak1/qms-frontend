import apiClient from './axios';

/**
 * Phase 4 Stage 7M — Access Review API wrapper.
 * Matches AccessReviewController under /api/v1/access-review.
 */

export const listCyclesApi   = () => apiClient.get('/api/v1/access-review/cycles');
export const getCycleApi     = (id) => apiClient.get(`/api/v1/access-review/cycles/${id}`);
export const createCycleApi  = (body) =>
  apiClient.post('/api/v1/access-review/cycles', body);
export const openCycleApi    = (id) =>
  apiClient.post(`/api/v1/access-review/cycles/${id}/open`);
export const closeCycleApi   = (id) =>
  apiClient.post(`/api/v1/access-review/cycles/${id}/close`);
export const cycleSummaryApi = (id) =>
  apiClient.get(`/api/v1/access-review/cycles/${id}/summary`);
export const cycleLinesApi   = (id) =>
  apiClient.get(`/api/v1/access-review/cycles/${id}/lines`);
export const myPendingLinesApi = () =>
  apiClient.get('/api/v1/access-review/lines/mine');
export const attestLineApi   = (lineId, verdict, comment) =>
  apiClient.post(`/api/v1/access-review/lines/${lineId}/attest`, { verdict, comment });
export const effectivePermissionsApi = (userId) =>
  apiClient.get(`/api/v1/access-review/effective-permissions/${userId}`);
