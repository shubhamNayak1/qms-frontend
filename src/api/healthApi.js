import apiClient from './axios';

// Public endpoint that returns build + schema metadata. See
// SystemInfoController on the backend. Response:
//   { status, version, commit, buildTime, schemaVersion, database }
export const getHealthApi = () => apiClient.get('/api/v1/system/info');
