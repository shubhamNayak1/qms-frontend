import apiClient from './axios';

// The BaserasTech support account, for the customer's administrator:
// { username, name, enabled, lastLoginAt }. BaserasTech itself can't switch it.
export const getVendorAccessApi     = () => apiClient.get('/api/v1/admin/vendor-access');
export const enableVendorAccessApi  = () => apiClient.patch('/api/v1/admin/vendor-access/enable');
export const disableVendorAccessApi = () => apiClient.patch('/api/v1/admin/vendor-access/disable');
