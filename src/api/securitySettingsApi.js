import apiClient from './axios';

/**
 * Phase 4 Stage 8J — Admin security settings.
 * Backend: /api/v1/admin/security-settings.
 *
 * Keys handled by the backend validator:
 *   failed_login_lockout_threshold   (2..100)
 *   failed_login_lockout_minutes     (1..1440)
 *   captcha_after_failed_attempts    (1..100)  ← the CAPTCHA threshold widget
 *   password_expiry_days             (7..3650)
 *   password_expiry_warn_days        (0..365)
 *   min_username_length              (3..50)
 *   session_idle_minutes             (1..1440)
 */

export const listSecuritySettingsApi = () =>
  apiClient.get('/api/v1/admin/security-settings');

// Body: { settingKey, settingValue, label, description }
export const saveSecuritySettingApi = (body) =>
  apiClient.post('/api/v1/admin/security-settings', body);

// Phase 4 Stage 9B — tiny pre-auth read, used by the Create User form
// and the first-login change-password flow to show live help text.
// Returns { minUsernameLength }.
export const getPublicSecuritySettingsApi = () =>
  apiClient.get('/api/v1/admin/security-settings/public');
