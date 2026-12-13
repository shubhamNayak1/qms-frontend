import apiClient from './axios';

/**
 * Phase 4 Stage 8I — User Groups (Cross-Functional Teams) API.
 * Backend: /api/v1/user-groups.
 */

export const listUserGroupsApi = (activeOnly = true) =>
  apiClient.get('/api/v1/user-groups', { params: { activeOnly } });

export const getUserGroupApi = (id) =>
  apiClient.get(`/api/v1/user-groups/${id}`);

export const groupsForUserApi = (userId) =>
  apiClient.get(`/api/v1/user-groups/for-user/${userId}`);

// Body: { code, name, description, purpose, isActive }
export const createUserGroupApi = (body) =>
  apiClient.post('/api/v1/user-groups', body);

export const updateUserGroupApi = (id, body) =>
  apiClient.put(`/api/v1/user-groups/${id}`, body);

export const retireUserGroupApi = (id) =>
  apiClient.delete(`/api/v1/user-groups/${id}`);

// Body: { userId, roleInGroup ("MEMBER" | "LEAD") }
export const addUserGroupMemberApi = (groupId, body) =>
  apiClient.post(`/api/v1/user-groups/${groupId}/members`, body);

export const removeUserGroupMemberApi = (groupId, userId) =>
  apiClient.delete(`/api/v1/user-groups/${groupId}/members/${userId}`);
