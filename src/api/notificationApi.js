import apiClient from './axios';

// Lightweight — badge count only (poll frequently)
export const getNotificationCountApi = () =>
  apiClient.get('/api/v1/notifications/count');

// Full list + counts (only when panel is open)
export const getNotificationsApi = () =>
  apiClient.get('/api/v1/notifications');

// Messages about what happened (status changes, mentions, documents). They stay.
export const getUnreadMessageCountApi = () =>
  apiClient.get('/api/v1/inapp-notify/unread-count');
export const getMessagesApi = (page = 0, size = 20) =>
  apiClient.get('/api/v1/inapp-notify', { params: { page, size } });
export const markMessageReadApi = (id) =>
  apiClient.post(`/api/v1/inapp-notify/${id}/read`);
export const markAllMessagesReadApi = () =>
  apiClient.post('/api/v1/inapp-notify/read-all');
