import apiClient from './axios';

// GET  /api/v1/dashboard/my-hidden-tiles      — list of tile keys hidden
//                                                for the current user
// GET  /api/v1/admin/dashboard-tiles          — full per-role matrix
// PUT  /api/v1/admin/dashboard-tiles/{role}   — replace hidden list for role

export const getMyHiddenTilesApi = () =>
  apiClient.get('/api/v1/dashboard/my-hidden-tiles');

export const getDashboardTileMatrixApi = () =>
  apiClient.get('/api/v1/admin/dashboard-tiles');

export const setDashboardTileHiddenApi = (roleName, hidden) =>
  apiClient.put(`/api/v1/admin/dashboard-tiles/${encodeURIComponent(roleName)}`, hidden);

// Dashboard insights (trends, ageing, on-time closure) and the personal /
// team calendar of open deadlines.
export const getDashboardInsightsApi = (module, department) =>
  apiClient.get('/api/v1/dashboard/insights', { params: { module: module || undefined, department: department || undefined } });
// Per-record deadline / age / next actor for one QMS module's list.
export const getQmsWorklistApi = (module) => apiClient.get('/api/v1/dashboard/worklist', { params: { module } });
export const getMyCalendarApi = () => apiClient.get('/api/v1/dashboard/calendar');

// Training status of the HOD's department team.
export const getTeamTrainingApi = () => apiClient.get('/api/v1/dashboard/team-training');
