import apiClient from './axios';

/**
 * Phase 4 Stage 7N — User Delegation (Out-of-Office) API wrapper.
 * Matches UserDelegationController at /api/v1/user/delegations.
 *
 * Scope ∈ { ALL, APPROVALS, TASKS }
 * Status ∈ { SCHEDULED, ACTIVE, EXPIRED, REVOKED } (server-managed)
 */

export const myOutgoingDelegationsApi = () =>
  apiClient.get('/api/v1/user/delegations/mine/outgoing');

export const myIncomingDelegationsApi = () =>
  apiClient.get('/api/v1/user/delegations/mine/incoming');

export const activeDelegateForApi = (grantorId, scope = 'ALL') =>
  apiClient.get(`/api/v1/user/delegations/active-for/${grantorId}`, {
    params: { scope },
  });

// Body: { delegateId, startAt (ISO-local), endAt, scope, reason }
// grantorId is set server-side from the signed-in user.
export const createDelegationApi = (body) =>
  apiClient.post('/api/v1/user/delegations', body);

export const revokeDelegationApi = (id) =>
  apiClient.post(`/api/v1/user/delegations/${id}/revoke`);

// People to choose from: id, fullName, username, department. Open to every user.
export const delegationPeopleApi = () =>
  apiClient.get('/api/v1/user/delegations/people');
