import apiClient from './axios';

/**
 * Phase 4 Stage 7L — Admin Transfer-Records API wrapper.
 * Matches RecordTransferController under /api/v1/admin/record-transfer
 * including the Stage 7J per-record line endpoints.
 */

export const listRecentTransfersApi = () =>
  apiClient.get('/api/v1/admin/record-transfer');

export const listTransfersForUserApi = (fromUserId) =>
  apiClient.get(`/api/v1/admin/record-transfer/for-user/${fromUserId}`);

// Count non-terminal records that WOULD move. Side-effect-free.
export const previewTransferApi = (fromUserId, scope = 'ALL') =>
  apiClient.get('/api/v1/admin/record-transfer/preview', {
    params: { fromUserId, scope },
  });

// Execute: body { fromUserId, toUserId, scope, reason }. SUPER_ADMIN only.
export const executeTransferApi = (body) =>
  apiClient.post('/api/v1/admin/record-transfer/execute', body);

// Phase 4 Stage 7J — per-record detail for one transfer.
export const listTransferLinesApi = (transferId) =>
  apiClient.get(`/api/v1/admin/record-transfer/${transferId}/lines`);

// Phase 4 Stage 7J — transfer history for one specific record.
export const listRecordTransferHistoryApi = (recordType, recordId) =>
  apiClient.get('/api/v1/admin/record-transfer/record-history', {
    params: { recordType, recordId },
  });
