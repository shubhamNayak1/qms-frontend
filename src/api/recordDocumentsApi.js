import apiClient from './axios';

// Documents of a QMS record, and the records of a document.
const BASE = '/api/v1/qms/record-documents';
export const getRecordDocumentsApi = (recordType, recordId) => apiClient.get(BASE, { params: { recordType, recordId } });
export const getRecordsOfDocumentApi = (documentId) => apiClient.get(`${BASE}/of-document/${documentId}`);
export const addRecordDocumentApi = (recordType, recordId, documentId) =>
  apiClient.post(BASE, { recordType, recordId, documentId }, { esignMeaning: 'Add a document to a record' });
export const endRecordDocumentApi = (id, reason) => apiClient.post(`${BASE}/${id}/end`, { reason }, { esignMeaning: 'Take a document off a record' });
