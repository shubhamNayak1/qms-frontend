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
