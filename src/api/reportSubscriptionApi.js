import apiClient from './axios';

/**
 * Phase 4 Stage 10D — Report subscriptions.
 *
 * Each user manages their own list; the scheduler runs daily at 08:00
 * Asia/Kolkata. Delivery is by email with a link back to the download
 * endpoint on the run row.
 */

export const listReportSubscriptionsApi = () =>
  apiClient.get('/api/v1/reports/subscriptions');

export const getReportSubscriptionApi = (id) =>
  apiClient.get(`/api/v1/reports/subscriptions/${id}`);

export const saveReportSubscriptionApi = (payload) =>
  apiClient.post('/api/v1/reports/subscriptions', payload);

export const deleteReportSubscriptionApi = (id) =>
  apiClient.delete(`/api/v1/reports/subscriptions/${id}`);

export const runReportSubscriptionApi = (id) =>
  apiClient.post(`/api/v1/reports/subscriptions/${id}/run-now`);

export const listReportSubscriptionRunsApi = (id) =>
  apiClient.get(`/api/v1/reports/subscriptions/${id}/runs`);

export const downloadReportSubscriptionRunApi = (runId) =>
  apiClient.get(`/api/v1/reports/subscriptions/runs/${runId}/download`, {
    responseType: 'blob',
  });
