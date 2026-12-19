import apiClient from './axios';

export const getRolesApi = (params) =>
  apiClient.get('/api/v1/roles', { params });

// includeDisabled: the roles admin page lists disabled roles too (pickers do not).
export const getAllRolesFlatApi = (includeDisabled = false) =>
  apiClient.get('/api/v1/roles/all', { params: includeDisabled ? { includeDisabled: true } : undefined });

export const getRoleByIdApi = (id) =>
  apiClient.get(`/api/v1/roles/${id}`);

// CreateRoleRequest: { name* (UPPER_SNAKE_CASE), displayName*, description, permissionIds[] }
export const createRoleApi = (data) =>
  apiClient.post('/api/v1/roles', data);

export const updateRoleApi = (id, data) =>
  apiClient.put(`/api/v1/roles/${id}`, data);

// Roles are never deleted: they are disabled and can be enabled again.
export const disableRoleApi = (id) => apiClient.patch(`/api/v1/roles/${id}/disable`);
export const enableRoleApi  = (id) => apiClient.patch(`/api/v1/roles/${id}/enable`);

// AssignPermissionsRequest: { permissionIds: [] }
export const assignPermissionsApi = (id, permissionIds) =>
  apiClient.patch(`/api/v1/roles/${id}/permissions`, { permissionIds });

// Phase 4 Stage 9A — clone an existing role with its permissions.
export const cloneRoleApi = (id, newName, newDisplayName) =>
  apiClient.post(`/api/v1/roles/${id}/clone`, null, {
    params: { newName, newDisplayName },
  });
