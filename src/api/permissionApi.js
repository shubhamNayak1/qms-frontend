import apiClient from './axios';

// Permission catalogue
export const getAllPermissionsFlatApi = () =>
  apiClient.get('/api/v1/permissions/all');

// { "<userId>": [{ position, roleName }] } — positions that bring a role's QMS permissions
export const getUserPositionsApi = () => apiClient.get('/api/v1/permissions/positions');

// Per-user override endpoints (see UserPermissionController)
export const listUserOverridesApi = (userId) =>
  apiClient.get(`/api/v1/users/${userId}/permission-overrides`);

// Bulk — see UserPermissionBulkController. Returns a map of
// { "<userId>": [overrides], ... } with an entry per requested id
// (empty array when the user has no overrides).
export const listUserOverridesBulkApi = (userIds) =>
  apiClient.get('/api/v1/permission-overrides', {
    params: { userIds: userIds.join(',') },
  });

// body: { permissionId, grantType: 'GRANT' | 'REVOKE', reason? }
export const upsertUserOverrideApi = (userId, data) =>
  apiClient.put(`/api/v1/users/${userId}/permission-overrides`, data);

// Ends the override now (kept, shown as expired); nothing is deleted.
export const removeUserOverrideApi = (userId, permissionId) =>
  apiClient.post(`/api/v1/users/${userId}/permission-overrides/${permissionId}/end`);
