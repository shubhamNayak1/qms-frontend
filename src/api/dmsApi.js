import apiClient from './axios';
import { downloadFileName } from '../utils/helpers';

const sign = (meaning, ref) => ({ esignMeaning: meaning, esignRecordRef: ref });

// ── Inline images (R.2) ────────────────────────────────────────────────────
// Posts a single File blob as multipart; returns { url, key } the Quill
// editor embeds in <img src="…">. Used by RichTextField's default image
// handler so stored HTML carries URLs instead of base64 payloads.
export const uploadInlineImageApi = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post('/api/v1/dms/inline-images', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// ── Search & Read ──────────────────────────────────────────────────────────
// GET params: status, category, department, ownerId, search, page, size
export const getDocumentsApi = (params) =>
  apiClient.get('/api/v1/dms/documents', { params });

export const getDocumentByIdApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}`);

// GET /number/{docNumber}/current — latest effective version
export const getCurrentVersionApi = (docNumber) =>
  apiClient.get(`/api/v1/dms/documents/number/${docNumber}/current`);

// GET /number/{docNumber}/versions — full version chain, newest-first
export const getDocumentVersionsApi = (docNumber) =>
  apiClient.get(`/api/v1/dms/documents/number/${docNumber}/versions`);

// GET /{id}/approvals
export const getDocumentApprovalsApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}/approvals`);

// GET /stats
export const getDocumentStatsApi = () =>
  apiClient.get('/api/v1/dms/documents/stats');

// ── Upload ─────────────────────────────────────────────────────────────────
// POST / — multipart: file + metadata (JSON Blob)
// UploadRequest: { title*, category*, description, department, tags[],
//   accessLevel, effectiveDate, expiryDate, reviewDate,
//   changeSummary, isControlled, ownerId }
export const uploadDocumentApi = (formData) =>
  apiClient.post('/api/v1/dms/documents', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// POST /{id}/new-version — multipart same shape
export const uploadNewVersionApi = (id, formData) =>
  apiClient.post(`/api/v1/dms/documents/${id}/new-version`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// POST /{id}/pdf — the PDF of a draft that was uploaded as Word, Excel, …
export const addPdfApi = (doc, file) => {
  const fd = new FormData();
  fd.append('file', file);
  return apiClient.post(`/api/v1/dms/documents/${doc.id}/pdf`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, ...sign('Add the PDF of a document', `${doc.docNumber} v${doc.version}`) });
};

// ── Documents written in the app ───────────────────────────────────────────
// { details: same as the metadata of an upload, sections: [{ title*, html }] }
export const writeDocumentApi = (data) => apiClient.post('/api/v1/dms/written', data, sign('Create a document', data.details.title));
export const writeNewVersionApi = (doc, data) => apiClient.post(`/api/v1/dms/written/${doc.id}/new-version`, data, sign('Start a new version', doc.docNumber));
// → { revision, sections }; headings of the type when the version was uploaded as a file
export const getWrittenApi = (id) => apiClient.get(`/api/v1/dms/written/${id}`);
export const saveWrittenApi = (doc, data) => apiClient.put(`/api/v1/dms/written/${doc.id}`, data, sign('Change the text of a draft', `${doc.docNumber} v${doc.version}`));
export const previewWrittenApi = (data) => apiClient.post('/api/v1/dms/written/preview', data, { responseType: 'blob' });

// PUT /{id} — DRAFT only. Null fields are left as they are; clearDates empties dates.
export const updateDocumentApi = (id, data) =>
  apiClient.put(`/api/v1/dms/documents/${id}`, data);

// GET /{id}/readers — who downloaded this version and who confirmed reading it
export const getDocumentReadersApi = (id) =>
  apiClient.get(`/api/v1/dms/documents/${id}/readers`);

// ── Workflow ───────────────────────────────────────────────────────────────
// POST /{id}/submit   DRAFT → UNDER_REVIEW  { comments, approverIds }
export const submitDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/submit`, data);

// PUT /{id}/approvers  while UNDER_REVIEW  { approverIds }
export const changeApproversApi = (id, approverIds) =>
  apiClient.put(`/api/v1/dms/documents/${id}/approvers`, { approverIds });

// PUT /{id}/owner  { ownerId }
export const changeOwnerApi = (id, ownerId, reason) =>
  apiClient.put(`/api/v1/dms/documents/${id}/owner`, { ownerId, reason });

// People who can own a document / may approve this version: [{ id, name, username, department }]
export const getDmsPeopleApi = () => apiClient.get('/api/v1/dms/documents/people');
// step: REVIEW or APPROVAL; empty = the step the document is in
export const getApproverCandidatesApi = (id, step) =>
  apiClient.get(`/api/v1/dms/documents/${id}/approver-candidates`, { params: { step } });

// ── Periodic review: "no change needed" ────────────────────────────────────
// { nextReviewDate*, comments* }
export const reviewDocumentApi = (id, data) => apiClient.post(`/api/v1/dms/documents/${id}/reviews`, data);
export const getDocumentReviewsApi = (id) => apiClient.get(`/api/v1/dms/documents/${id}/reviews`);

// ── Numbered copies ────────────────────────────────────────────────────────
// keeper: { custodianId | custodianName, department, location }
// { type*, medium, quantity, keeper*, reason*, expiresOn, requestId, statement (certified copies) } → PDF, or 204 for an electronic copy
export const issueCopyApi = (id, data, ref) =>
  apiClient.post(`/api/v1/dms/documents/${id}/copies`, data, { responseType: 'blob', ...sign('Issue document copies', ref) });
export const getDocumentCopiesApi = (id) => apiClient.get(`/api/v1/dms/documents/${id}/copies`);
// params: show (open | recalled | overdue | closed), type, search, page, size
export const getCopyRegisterApi = (params) => apiClient.get('/api/v1/dms/copies', { params });
export const getMyCopiesApi = () => apiClient.get('/api/v1/dms/copies/mine');
export const getCopyCountsApi = () => apiClient.get('/api/v1/dms/copies/counts');
export const getCopyHistoryApi = (id) => apiClient.get(`/api/v1/dms/copies/${id}/history`);
export const getCopyReceiptApi = (id, stepId) => apiClient.get(`/api/v1/dms/copies/${id}/receipt/${stepId}`, { responseType: 'blob' });
export const openCopyApi = (id) => apiClient.get(`/api/v1/dms/copies/${id}/file`, { responseType: 'blob' });
export const receiveCopyApi = (c) => apiClient.post(`/api/v1/dms/copies/${c.id}/receive`, null, sign('Confirm that I received this copy', c.copyNumber));
export const transferCopyApi = (c, data) => apiClient.post(`/api/v1/dms/copies/${c.id}/transfer`, data, sign('Hand over a copy', c.copyNumber));
export const recallCopyApi = (c, data) => apiClient.post(`/api/v1/dms/copies/${c.id}/recall`, data, sign('Recall a copy', c.copyNumber));
export const closeCopyApi = (c, data) => apiClient.post(`/api/v1/dms/copies/${c.id}/close`, data, sign('Record what happened to a copy', c.copyNumber));
export const replaceCopyApi = (c, data) =>
  apiClient.post(`/api/v1/dms/copies/${c.id}/replace`, data, { responseType: 'blob', ...sign('Replace a copy', c.copyNumber) });
// { quantity*, department, location, reason* }
export const reprintCopyApi = (c, data) =>
  apiClient.post(`/api/v1/dms/copies/${c.id}/reprint`, data, { responseType: 'blob', ...sign('Print a copy again', c.copyNumber) });
export const askForCopyApi = (id, data, ref) => apiClient.post(`/api/v1/dms/documents/${id}/copy-requests`, data, sign('Ask for a controlled copy', ref));
export const getCopyRequestsApi = (own) => apiClient.get('/api/v1/dms/copy-requests', { params: { own } });
export const declineCopyRequestApi = (r, reason) =>
  apiClient.post(`/api/v1/dms/copy-requests/${r.id}/decline`, { reason }, sign('Decline a copy request', r.docNumber));
// The page behind the QR code: { c } or { d, v }
export const checkCopyApi = (params) => apiClient.get('/api/v1/dms/check', { params });

// { noDownloadCategories, noDownloadLevels, copyReturnDays }
export const getDmsSettingsApi = () => apiClient.get('/api/v1/dms/settings');
export const saveDmsSettingsApi = (data) => apiClient.put('/api/v1/dms/settings', data, sign('Change the document settings'));

export const downloadArchivedApi = (id, reason) =>
  apiClient.post(`/api/v1/dms/documents/${id}/archived`, { reason }, { responseType: 'blob' });

// ── Document numbering (Admin) ─────────────────────────────────────────────
// Document types: { code, name, active, requiredFields, reviewStep, reviewDays, approvalDays, reviewMonths }
export const getDocTypesApi = () => apiClient.get('/api/v1/dms/types');
export const addDocTypeApi = (data) => apiClient.post('/api/v1/dms/types', data, sign('Add a document type', data.name));
export const saveDocTypeApi = (code, data) => apiClient.put(`/api/v1/dms/types/${code}`, data, sign('Change a document type', data.name));

export const getNumberRulesApi = () => apiClient.get('/api/v1/dms/doc-number-config');
export const saveNumberRuleApi = (data) => apiClient.put('/api/v1/dms/doc-number-config', data);

// POST /{id}/approve   → APPROVED (if quorum met)
export const approveDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/approve`, data);

// POST /{id}/reject    → REJECTED
export const rejectDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/reject`, data);

// POST /{id}/publish   APPROVED → EFFECTIVE  { effectiveDate }
export const publishDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/publish`, data);

// POST /{id}/obsolete  EFFECTIVE → OBSOLETE  { reason* }
export const obsoleteDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/obsolete`, data);

// POST /{id}/withdraw  DRAFT/UNDER_REVIEW/APPROVED → WITHDRAWN  { reason* }
export const withdrawDocumentApi = (id, data) =>
  apiClient.post(`/api/v1/dms/documents/${id}/withdraw`, data);

// ── Download & Acknowledgement ─────────────────────────────────────────────
// GET /{id}/download?kind=
//   MARKED (default): an effective PDF says UNCONTROLLED COPY on every page
//   ORIGINAL: the plain file, for people with that permission;  VIEW: to read on screen
//   Header X-Download-Log-Id: set when the reader still has to confirm reading
export const downloadDocumentApi = (id, kind = 'MARKED') =>
  apiClient.get(`/api/v1/dms/documents/${id}/download`, { params: { kind }, responseType: 'blob' });

/** Save the file of a blob answer. Throws when it is empty rather than saving an empty file. */
export const saveDocumentDownload = (res, fallbackName) => {
  if (!res.data || res.data.size === 0) throw new Error('The server returned an empty file.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(res.data);
  a.download = downloadFileName(res) || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

// POST /downloads/{logId}/acknowledge — required for controlled docs
export const acknowledgeDocumentApi = (downloadLogId, recordRef) =>
  apiClient.post(`/api/v1/dms/documents/downloads/${downloadLogId}/acknowledge`, null, {
    esignMeaning: 'I have read and understood this document', esignRecordRef: recordRef,
  });

// ── Change requests ─────────────────────────────────────────────────────────
const CHANGES = '/api/v1/dms/changes';
export const getChangesApi = (params) => apiClient.get(CHANGES, { params });   // show: todo, open, closed; docNumber
export const getChangeApi = (id) => apiClient.get(`${CHANGES}/${id}`);
// data: { kind, documentId | title, reason*, wantedBy, category, urgent }; one save with its files
export const raiseChangeApi = (data, files = []) => {
  const fd = new FormData();
  fd.append('request', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  files.forEach((f) => fd.append('files', f));
  return apiClient.post(CHANGES, fd, { headers: { 'Content-Type': 'multipart/form-data' }, ...sign('Ask for a document change') });
};
export const addChangeFilesApi = (c, files) => {
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  return apiClient.post(`${CHANGES}/${c.id}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, ...sign('Add files to a change request', c.number) });
};
export const getChangeFileApi = (fileId) => apiClient.get(`${CHANGES}/files/${fileId}`, { responseType: 'blob' });
export const askAboutChangeApi = (id, question) => apiClient.post(`${CHANGES}/${id}/question`, { question }, sign('Ask for more information'));
export const answerChangeApi = (id, answer) => apiClient.post(`${CHANGES}/${id}/answer`, { answer }, sign('Answer a question about a change request'));
export const deferChangeApi = (id, until, reason) => apiClient.post(`${CHANGES}/${id}/defer`, { until, reason }, sign('Put a change request off'));
export const assessChangeApi = (id, items) => apiClient.put(`${CHANGES}/${id}/impact`, { items }, sign('Save the impact assessment'));
export const decideChangeApi = (id, accept, note) =>
  apiClient.post(`${CHANGES}/${id}/decision`, { accept, note: note || undefined }, sign(accept ? 'Accept a change request' : 'Decline a change request'));
export const finishChangeActionApi = (itemId, note) => apiClient.post(`${CHANGES}/items/${itemId}/finish`, { note: note || undefined }, sign('Finish an action'));
export const finishChangeApi = (id, reason) => apiClient.post(`${CHANGES}/${id}/finish`, { reason }, sign('Close a change request'));
export const cancelChangeApi = (id, reason) => apiClient.post(`${CHANGES}/${id}/cancel`, { reason }, sign('Cancel a change request'));

// ── Related documents ───────────────────────────────────────────────────────
export const getRelationsApi = (id) => apiClient.get(`/api/v1/dms/documents/${id}/relations`);
export const addRelationApi = (id, otherId, kind) => apiClient.post(`/api/v1/dms/documents/${id}/relations`, { otherId, kind }, sign('Relate two documents'));
export const checkRelationApi = (id, checkId, changeNeeded, note) =>
  apiClient.post(`/api/v1/dms/documents/${id}/relations/checks/${checkId}`, { changeNeeded, note }, sign('Record the check of a related document'));
export const endRelationApi = (id, relationId, reason) => apiClient.post(`/api/v1/dms/documents/${id}/relations/${relationId}/end`, { reason }, sign('End a relation'));

// ── Reserved numbers, documents without an owner, emergency release ─────────
export const getNumbersApi = () => apiClient.get('/api/v1/dms/numbers');
export const reserveNumberApi = (data) => apiClient.post('/api/v1/dms/numbers', data, sign('Reserve a document number'));
export const cancelNumberApi = (number, reason) => apiClient.post(`/api/v1/dms/numbers/${encodeURIComponent(number)}/cancel`, { reason }, sign('Cancel a document number', number));
export const getWithoutOwnerApi = () => apiClient.get('/api/v1/dms/documents/without-owner');
export const changeOwnersApi = (data) => apiClient.put('/api/v1/dms/documents/owner', data, sign('Hand over documents'));
export const releaseInEmergencyApi = (id, data) => apiClient.post(`/api/v1/dms/documents/${id}/emergency`, data, sign('Release in an emergency, before approval'));
export const checkEmergencyApi = (id, approved, comments) =>
  apiClient.post(`/api/v1/dms/documents/${id}/emergency/check`, { approved, comments: comments || undefined }, sign(approved ? 'Approve after emergency release' : 'Refuse after emergency release'));

// ── Required reading ────────────────────────────────────────────────────────
export const getReadingApi = (id) => apiClient.get(`/api/v1/dms/documents/${id}/reading`);
export const addReadingRuleApi = (id, data) => apiClient.post(`/api/v1/dms/documents/${id}/reading`, data, sign('Choose who must read a document'));
export const endReadingRuleApi = (id, ruleId, reason) => apiClient.post(`/api/v1/dms/documents/${id}/reading/${ruleId}/end`, { reason }, sign('Take someone off the reading list'));

// ── Places with QR codes ────────────────────────────────────────────────────
export const getPlacesApi = () => apiClient.get('/api/v1/dms/places');
export const getPlaceByCodeApi = (code) => apiClient.get(`/api/v1/dms/places/code/${encodeURIComponent(code)}`);
export const addPlaceApi = (data) => apiClient.post('/api/v1/dms/places', data, sign('Add a place', data.name));
export const savePlaceApi = (id, data) => apiClient.put(`/api/v1/dms/places/${id}`, data, sign('Change a place', data.name));
export const getPlaceLabelApi = (id) => apiClient.get(`/api/v1/dms/places/${id}/label`, { responseType: 'blob' });

// ── Archive and legal hold; what: archive, restore, hold, lift ───────────────
const KEEP_MEANING = { archive: 'Move a document to the archive', restore: 'Take a document out of the archive', hold: 'Place a legal hold', lift: 'Lift a legal hold' };
export const keepDocumentApi = (doc, what, reason) => apiClient.post(`/api/v1/dms/documents/${doc.id}/keep/${what}`, { reason }, sign(KEEP_MEANING[what], doc.docNumber));
export const compareVersionsApi = (id, other) => apiClient.get(`/api/v1/dms/documents/${id}/compare`, { params: { with: other } });

// ── My favourites and searches: preferences, so no signature ─────────────────
export const markFavouriteApi = (docNumber, on) => apiClient.put('/api/v1/dms/my/favourites', { docNumber, on });
export const getSearchesApi = () => apiClient.get('/api/v1/dms/my/searches');
export const saveSearchApi = (name, query) => apiClient.post('/api/v1/dms/my/searches', { name, query });
export const endSearchApi = (id) => apiClient.post(`/api/v1/dms/my/searches/${id}/end`);

// ── Templates ────────────────────────────────────────────────────────────────
const FORM = { headers: { 'Content-Type': 'multipart/form-data' } };
export const getTemplatesApi = () => apiClient.get('/api/v1/dms/templates');
export const addTemplateApi = (file, name, category) => {
  const fd = new FormData();
  fd.append('file', file); fd.append('name', name); if (category) fd.append('category', category);
  return apiClient.post('/api/v1/dms/templates', fd, { ...FORM, ...sign('Add a document template', name) });
};
export const switchTemplateApi = (t, active) => apiClient.put(`/api/v1/dms/templates/${t.id}`, { active }, sign(active ? 'Switch a template on' : 'Switch a template off', t.name));
// params: title, number, department fill the marks of a Word template
export const getTemplateFileApi = (id, params) => apiClient.get(`/api/v1/dms/templates/${id}/file`, { params, responseType: 'blob' });

// ── Import ───────────────────────────────────────────────────────────────────
export const getImportListApi = () => apiClient.get('/api/v1/dms/import/template', { responseType: 'blob' });
export const checkImportApi = (list, names) => {
  const fd = new FormData();
  fd.append('list', list); names.forEach((n) => fd.append('names', n));
  return apiClient.post('/api/v1/dms/import/check', fd, FORM);
};
export const runImportApi = (list, files, allowDuplicates) => {
  const fd = new FormData();
  fd.append('list', list); files.forEach((f) => fd.append('files', f)); fd.append('allowDuplicates', allowDuplicates);
  return apiClient.post('/api/v1/dms/import', fd, { ...FORM, ...sign('Import documents') });
};

// How pages look. Body: { look: logo, stamp and watermark, frame: header, footer and page numbers or null }
export const getPageLookApi = () => apiClient.get('/api/v1/dms/look');
export const savePageLookApi = (body) => apiClient.put('/api/v1/dms/look', body, sign('Change the page design and stamps'));
export const getPageSampleApi = (body) => apiClient.post('/api/v1/dms/look/sample', body, { responseType: 'blob' });
