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

// Groups are never deleted: they are disabled (retired) and can be enabled again.
export const retireUserGroupApi = (id) =>
  apiClient.patch(`/api/v1/user-groups/${id}/disable`);
export const enableUserGroupApi = (id) =>
  apiClient.patch(`/api/v1/user-groups/${id}/enable`);

// Body: { userId, roleInGroup ("MEMBER" | "LEAD") }
export const addUserGroupMemberApi = (groupId, body) =>
  apiClient.post(`/api/v1/user-groups/${groupId}/members`, body);

// Ends the membership (kept in history); nothing is deleted.
export const removeUserGroupMemberApi = (groupId, userId) =>
  apiClient.post(`/api/v1/user-groups/${groupId}/members/${userId}/remove`);
