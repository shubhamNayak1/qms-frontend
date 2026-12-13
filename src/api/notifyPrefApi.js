import apiClient from './axios';

/**
 * Phase 4 Stage 8K — user notification preferences.
 * Backend: /api/v1/notify/prefs/mine
 *
 * The server stores one row per (user, eventCode); absence means
 * "default-on" — the user is opted in to that event. Writing
 * { eventCode, enabled: false } opts out; writing it again with
 * { enabled: true } opts back in.
 */

export const myNotifyPrefsApi = () =>
  apiClient.get('/api/v1/notify/prefs/mine');

// Body: { eventCode, enabled }
export const setMyNotifyPrefApi = (body) =>
  apiClient.post('/api/v1/notify/prefs/mine', body);

export const myDeliveryLogApi = () =>
  apiClient.get('/api/v1/notify/delivery-log/mine');

// Phase 4 Stage 8M — per-user digest cadence.
// GET returns { frequency: IMMEDIATE | DAILY | WEEKLY }
export const myDigestApi = () =>
  apiClient.get('/api/v1/notify/digest/mine');

// Body: { frequency }
export const setMyDigestApi = (body) =>
  apiClient.post('/api/v1/notify/digest/mine', body);
