import apiClient from './axios';

const at = (slug, id) => `/api/v1/qms/${slug}/${id}/investigation`;
export const getInvestigationApi = (slug, id) => apiClient.get(at(slug, id));
export const getInvestigatorsApi = () => apiClient.get('/api/v1/qms/investigators');
export const saveInvestigationApi = (slug, id, data) => apiClient.put(at(slug, id), data, { esignMeaning: 'Save the investigation' });
export const completeInvestigationApi = (slug, id) => apiClient.post(`${at(slug, id)}/complete`, {}, { esignMeaning: 'Finish the investigation' });
