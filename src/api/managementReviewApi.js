import apiClient from './axios';

/**
 * Phase 4 Stage 10B — Management Review KPI pack.
 * Backend: /api/v1/reports/management-review/*
 *
 * The list + metadata endpoints return JSON; /download returns a PDF
 * blob that a caller streams via managementReviewDownload().
 */

export const listManagementReviewsApi = () =>
  apiClient.get('/api/v1/reports/management-review');

export const getManagementReviewApi = (id) =>
  apiClient.get(`/api/v1/reports/management-review/${id}`);

export const generateManagementReviewApi = ({ from, to, kind = 'AD_HOC' }) =>
  apiClient.post('/api/v1/reports/management-review/generate', null, {
    params: { from, to, kind },
  });

// Packs are never deleted: they are disabled and can be enabled again.
export const disableManagementReviewApi = (id) => apiClient.patch(`/api/v1/reports/management-review/${id}/disable`);
export const enableManagementReviewApi  = (id) => apiClient.patch(`/api/v1/reports/management-review/${id}/enable`);

export const downloadManagementReviewApi = (id) =>
  apiClient.get(`/api/v1/reports/management-review/${id}/download`, {
    responseType: 'blob',
  });

/**
 * Phase 4 Stage 10F — QRM derived closure status.
 * Returns {derivedStatus, pendingWith, …} so the UI can stop showing
 * "pending from QA" for every mid-mitigation risk.
 */
export const getRiskClosureStatusApi = (riskId) =>
  apiClient.get(`/api/v1/qms/risks/${riskId}/closure-status`);

/**
 * Phase 4 Stage 10C — longitudinal risk trending (one row per month, level).
 */
export const getRiskTrendingApi = () =>
  apiClient.get('/api/v1/reports/bi/risk-trending');
