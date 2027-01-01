import apiClient from './axios';

const REG = '/api/v1/qms/registers';
const QMS = '/api/v1/qms';

export const getRegisterOverviewApi = () => apiClient.get(`${REG}/overview`);
export const getRegisterPeopleApi = () => apiClient.get(`${REG}/people`);
export const getCapaOwnersApi = () => apiClient.get(`${REG}/capa-people`);
export const listRegisterApi  = (path) => apiClient.get(`${QMS}/${path}`);
export const getRegisterRowsApi = (path, id, part) => apiClient.get(`${QMS}/${path}/${id}/${part}`);
export const postRegisterApi  = (path, data, meaning) => apiClient.post(`${QMS}/${path}`, data ?? {}, { esignMeaning: meaning });
export const putRegisterApi   = (path, data, meaning) => apiClient.put(`${QMS}/${path}`, data, { esignMeaning: meaning });

export const listRegisterFilesApi = (key, id) => apiClient.get(`${REG}/${key}/${id}/files`);
export const addRegisterFileApi = (key, id, file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post(`${REG}/${key}/${id}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, esignMeaning: `Add file: ${file.name}` });
};
export const getRegisterFileApi = (fileId) => apiClient.get(`${REG}/files/${fileId}`, { responseType: 'blob' });
export const getRegisterHistoryApi = (key, id) => apiClient.get(`${REG}/${key}/${id}/history`);
export const getRegisterPdfApi = (key, id) => apiClient.get(`${REG}/${key}/${id}/report.pdf`, { responseType: 'blob' });
