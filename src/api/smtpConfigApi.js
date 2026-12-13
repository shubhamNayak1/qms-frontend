import apiClient from './axios';

/**
 * Phase 4 Stage 8L — SMTP admin config.
 * Backend: /api/v1/admin/smtp.
 *
 * The server never returns the password. hasPassword tells the UI
 * whether a value is stored so it can show a neutral placeholder.
 */

export const getSmtpConfigApi = () =>
  apiClient.get('/api/v1/admin/smtp');

// Body: { host, port, username, password (null=keep, ""=clear, else=set),
//         fromAddress, fromName, useAuth, useStarttls, useSsl, isActive }
export const saveSmtpConfigApi = (body) =>
  apiClient.put('/api/v1/admin/smtp', body);

// Body: { to, message }
export const smtpTestSendApi = (body) =>
  apiClient.post('/api/v1/admin/smtp/test-send', body);
