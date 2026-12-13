import apiClient from './axios';

// GET /api/v1/users?search=&department=&isActive=&page=0&size=20
export const getUsersApi = (params) =>
  apiClient.get('/api/v1/users', { params });

export const getUserByIdApi = (id) =>
  apiClient.get(`/api/v1/users/${id}`);

// CreateUserRequest: { username, email, password, firstName, lastName, phone, department, designation, employeeId, roleIds }
export const createUserApi = (data) =>
  apiClient.post('/api/v1/users', data);

// UpdateUserRequest: { firstName, lastName, phone, department, designation, employeeId, profilePictureUrl, isActive }
export const updateUserApi = (id, data) =>
  apiClient.put(`/api/v1/users/${id}`, data);

export const deleteUserApi = (id) =>
  apiClient.delete(`/api/v1/users/${id}`);

// AssignRolesRequest: { roleIds: [1,2] }
export const assignRolesApi = (id, roleIds) =>
  apiClient.patch(`/api/v1/users/${id}/roles`, { roleIds });

export const activateUserApi = (id) =>
  apiClient.patch(`/api/v1/users/${id}/activate`);

export const deactivateUserApi = (id) =>
  apiClient.patch(`/api/v1/users/${id}/deactivate`);

// ChangePasswordRequest: { currentPassword, newPassword, confirmPassword }
export const changePasswordApi = (id, data) =>
  apiClient.patch(`/api/v1/users/${id}/change-password`, data);

// AdminResetPasswordRequest: { newPassword }
// SUPER_ADMIN-only — sets a temporary password and forces the user to change it on next login.
export const adminResetPasswordApi = (id, newPassword) =>
  apiClient.patch(`/api/v1/users/${id}/admin-reset-password`, { newPassword });

// BulkUserUploadRequest: { users: CreateUserRequest[], autoGeneratePasswords: bool }
// Returns BulkUserUploadResponse { total, created, failed, createdUsers[], errors[] }
export const bulkUploadUsersApi = (data) =>
  apiClient.post('/api/v1/users/bulk', data);

// Phase 4 Stage 9A — clear a login-failure lockout.
// Captured as an ADMIN_UNLOCK e-signature: requires the admin's
// current password and a reason. Pass both as query params.
export const unlockUserApi = (id, signaturePassword, reason) =>
  apiClient.patch(`/api/v1/users/${id}/unlock`, null, {
    params: { signaturePassword, reason },
  });
