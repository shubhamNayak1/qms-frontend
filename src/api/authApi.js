import apiClient from './axios';
import { TEST_AS_HEADER } from '../utils/testAs';

export const loginApi = (credentials) =>
  apiClient.post('/api/v1/auth/login', credentials);
// LoginRequest: { usernameOrEmail, password, captchaId, captchaAnswer }

// After several wrong sign-ins a picture must be solved: { required, id, image }
export const captchaApi = (usernameOrEmail) =>
  apiClient.post('/api/v1/auth/captcha', { usernameOrEmail });

// The token is passed along: the page forgets it right after this call starts.
export const logoutApi = (token) =>
  apiClient.post('/api/v1/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } });

export const refreshTokenApi = (refreshToken) =>
  apiClient.post('/api/v1/auth/refresh', { refreshToken });

export const forgotPasswordApi = (email) =>
  apiClient.post('/api/v1/auth/forgot-password', { email });

export const resetPasswordApi = (data) =>
  apiClient.post('/api/v1/auth/reset-password', data);
// ResetPasswordRequest: { token, newPassword, confirmPassword }

export const getMeApi = () =>
  apiClient.get('/api/v1/auth/me');

export const changePasswordApi = (userId, data) =>
  apiClient.patch(`/api/v1/users/${userId}/change-password`, data);
// ChangePasswordRequest: { currentPassword, newPassword, confirmPassword }

// "Test as" (test installations only): who can be tested, and the notes of starting and ending.
export const testAsPeopleApi = () => apiClient.get('/api/v1/auth/test-as');
export const testAsStartApi = (username) =>
  apiClient.post('/api/v1/auth/test-as/start', null, { headers: { [TEST_AS_HEADER]: username } });
export const testAsStopApi = () => apiClient.post('/api/v1/auth/test-as/stop');

// 21 CFR Part 11 e-signature gate (Round-2 E3) — verifies the current user's
// password before a QMS workflow transition. Server logs the verification
// on the audit_log and returns 204 No Content on success.
//   ESignRequest: { username, password, meaning }
export const eSignApi = (data) =>
  apiClient.post('/api/v1/auth/e-sign', data);
