import React, { useState, useRef, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Grid, Alert, Box, Typography,
  CircularProgress, FormControlLabel, Switch, Chip, Autocomplete, Tab, Tabs,
} from '@mui/material';
import {
  CloudUpload as UploadIcon,
  InsertDriveFile as FileIcon,
} from '@mui/icons-material';
import { getChangesApi, getNumbersApi, getTemplateFileApi, getTemplatesApi, saveDocumentDownload, uploadDocumentApi, uploadNewVersionApi, updateDocumentApi, getDmsPeopleApi, getWrittenApi, writeDocumentApi, writeNewVersionApi } from '../../api/dmsApi';
import { blobErrorMessage } from '../../utils/helpers';
import { listDepartmentsApi } from '../../api/orgApi';
import PeoplePicker from './PeoplePicker';
import SectionsEditor, { fromSections, sectionsProblem, toSections } from './SectionsEditor';
import PdfPreview from './PdfPreview';
import { Segmented } from '../../components/ui';
import { RISK_LEVELS, useDocTypes } from './docTypes';

// ── Constants ──────────────────────────────────────────────────────────────
/** File types DMS stores — same list as dms.upload.allowed-mime-types on the server. */
const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg';

export const ACCESS_LEVELS = [
  { value: 'PUBLIC',       label: 'Public — everyone with document access' },
  { value: 'RESTRICTED',   label: 'Restricted — only its department' },
  { value: 'CONFIDENTIAL', label: 'Confidential — people who can view all documents' },
  { value: 'TOP_SECRET',   label: 'Top Secret — owner, author and approvers only' },
];

const EMPTY_FORM = {
  title:         '',
  category:      'SOP',
  description:   '',
  department:    '',
  tags:          '',
  accessLevel:   'PUBLIC',
  effectiveDate: '',
  reviewDate:    '',
  expiryDate:    '',
  changeSummary: '',
  isControlled:  false,
  owner:         null,
  site: '', process: '', riskLevel: '', retentionCategory: '', paperLocation: '',
  publisher: '', edition: '', sourceLink: '', temporary: false, reservedNumber: '',
};

/** Same limit as the server (dms.upload.max-file-size-bytes). */
const MAX_MB = 50;

// ── File Drop Zone ─────────────────────────────────────────────────────────
const FileDropZone = ({ file, onChange }) => {
  const ref = useRef();
  return (
    <Box
      sx={{
        p: 2.5, border: '2px dashed', borderRadius: 2, textAlign: 'center',
        cursor: 'pointer', transition: 'all 0.15s',
        borderColor: file ? 'primary.main' : 'grey.300',
        bgcolor:     file ? 'primary.50'   : 'grey.50',
        '&:hover':   { borderColor: 'primary.main', bgcolor: 'primary.50' },
      }}
      onClick={() => ref.current?.click()}
    >
      {file ? (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
          <FileIcon color="primary" />
          <Typography variant="body2" color="primary.main" fontWeight={600} noWrap sx={{ maxWidth: 300 }}>
            {file.name}
          </Typography>
          <Chip
            label={file.size < 1024 * 1024
              ? `${(file.size / 1024).toFixed(0)} KB`
              : `${(file.size / 1024 / 1024).toFixed(1)} MB`}
            size="small"
          />
        </Box>
      ) : (
        <>
          <UploadIcon sx={{ fontSize: 32, color: 'grey.400', mb: 0.5 }} />
          <Typography variant="body2" color="text.secondary">
            Click to select a file
          </Typography>
          <Typography variant="caption" color="text.disabled">
            PDF, Word, Excel, PowerPoint, PNG or JPG, up to {MAX_MB} MB
          </Typography>
        </>
      )}
      <input ref={ref} type="file" accept={FILE_ACCEPT} hidden onChange={(e) => onChange(e.target.files[0])} />
    </Box>
  );
};

// ── Main Component ─────────────────────────────────────────────────────────
const day = (iso) => (iso ? String(iso).slice(0, 10) : '');
// Optional details, saved as they are
const EXTRA = ['site', 'process', 'retentionCategory', 'publisher', 'edition', 'sourceLink'];
const DATES = ['effectiveDate', 'reviewDate', 'expiryDate'];

// newVersionFor: pass a document object to upload a new version of it
// request:       the accepted change request this upload carries out
// write:         start with writing the text here instead of choosing a file
// editing:       pass a draft to change its details (its file stays)
const UploadDocumentDialog = ({ open, onClose, onUploaded, newVersionFor = null, editing = null, request = null, write = false }) => {
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [file,      setFile]      = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error,     setError]     = useState(null);

  const [onPaper,   setOnPaper]   = useState(false);   // no file: the original is on paper
  const [writing,   setWriting]   = useState(false);   // the text is written here
  const [part,      setPart]      = useState('details');
  const [sections,  setSections]  = useState(() => toSections([]));
  const [touched,   setTouched]   = useState(false);   // the text was changed by hand
  const [preview,   setPreview]   = useState(null);
  const [duplicate, setDuplicate] = useState(null);    // what the server says is the same
  const types = useDocTypes();

  const [requests, setRequests] = useState([]);   // accepted ones this version carries out
  const [accepted, setAccepted] = useState([]);
  const [numbers,  setNumbers]  = useState([]);

  const [major,     setMajor]     = useState(false);   // 2.0 instead of 1.1
  const [templates, setTemplates] = useState([]);

  const [people,      setPeople]      = useState([]);
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    if (!open) return;
    getDmsPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => setPeople([]));
    listDepartmentsApi().then(({ data }) => setDepartments((data?.data || []).map((d) => d.name).filter(Boolean))).catch(() => {});
  }, [open]);

  const versionOf = newVersionFor?.docNumber;
  useEffect(() => {
    if (!open || editing) return;
    if (versionOf) {
      getChangesApi({ docNumber: versionOf, show: 'open' }).then(({ data }) => {
        const list = (data?.data || []).filter((c) => c.status === 'ACCEPTED' && c.kind === 'CHANGE');
        setAccepted(list); setRequests(list);
      }).catch(() => { setAccepted([]); setRequests(request ? [request] : []); });
    } else {
      setRequests(request ? [request] : []);
      if (request) setForm((f) => ({ ...f, title: request.title }));
      getNumbersApi().then(({ data }) => setNumbers((data?.data || []).filter((n) => n.status === 'RESERVED'))).catch(() => setNumbers([]));
    }
  }, [open, editing, versionOf, request]);

  useEffect(() => {
    if (open && !editing && !versionOf) getTemplatesApi().then(({ data }) => setTemplates((data?.data || []).filter((t) => t.active))).catch(() => setTemplates([]));
  }, [open, editing, versionOf]);
  const takeTemplate = async (t) => {
    setError(null);
    try {
      saveDocumentDownload(await getTemplateFileApi(t.id, { title: form.title.trim() || undefined, number: form.reservedNumber || undefined, department: form.department.trim() || undefined }), t.fileName);
    } catch (err) { setError(await blobErrorMessage(err, 'The template could not be downloaded.')); }
  };

  const isNewVersion = !!newVersionFor;
  const source = editing || newVersionFor;
  const type = types.find((t) => t.code === form.category);
  const needs = (key) => !!type?.requiredFields.includes(key) && !(key === 'reviewDate' && type.reviewMonths);
  const external = !!type?.external;
  const online = external && !file && !onPaper && !!form.sourceLink.trim();   // the link stands in for the file
  const corrected = newVersionFor?.status === 'REJECTED';

  // Written documents go on with their text, new ones start with the headings of their type.
  const goOn = !!newVersionFor?.written;
  useEffect(() => { if (open && !editing) setWriting(goOn || write); }, [open, editing, goOn, write]);
  const sourceId = newVersionFor?.id;
  useEffect(() => {
    if (!open || !sourceId) return;
    getWrittenApi(sourceId).then(({ data }) => setSections(toSections(data.data.sections))).catch(() => setError('The text of this document could not be loaded. Close this window and try again.'));
  }, [open, sourceId]);
  const outline = type?.outline || '';
  useEffect(() => {
    if (open && !sourceId && !touched) setSections(toSections(outline.split('\n').filter(Boolean).map((title) => ({ title }))));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceId, outline]);

  // Start from what the document already says.
  useEffect(() => {
    if (!open || !source) return;
    setForm({
      title: source.title || '', category: source.category, description: source.description || '',
      department: source.department || '', tags: source.tags || '', accessLevel: source.accessLevel || 'PUBLIC',
      effectiveDate: editing ? day(source.effectiveDate) : '',
      reviewDate: day(source.reviewDate), expiryDate: day(source.expiryDate),
      changeSummary: editing ? (source.changeSummary || '') : '', isControlled: !!source.isControlled,
      ...Object.fromEntries([...EXTRA, 'riskLevel', 'paperLocation'].map((k) => [k, source[k] || ''])),
      temporary: !!source.temporary, reservedNumber: '',
      owner: source.ownerId ? { id: source.ownerId, name: source.ownerName } : null,
    });
    setOnPaper(!!source.paperLocation);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source?.id]);

  const reset = () => { setForm(EMPTY_FORM); setFile(null); setError(null); setOnPaper(false); setDuplicate(null); setMajor(false); setTouched(false); setPart('details'); setPreview(null); setWriting(false); };
  const finish = () => { reset(); onClose(); };
  const handleClose = () => { if (!uploading && (!writing || !touched || window.confirm('Close without saving what you wrote?'))) finish(); };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value, ...(key === 'category' && { reservedNumber: '' }) }));

  const handleUpload = async (allowDuplicate = false) => {
    setDuplicate(null);
    const problem = writing ? sectionsProblem(sections) : null;
    if (problem) { setPart('text'); setError(problem); return; }
    if (!editing && !writing && !onPaper && !file && !online) { setError(external ? 'Select a file or enter a link.' : 'Please select a file.'); return; }
    if (form.temporary && !form.expiryDate) { setError('A temporary instruction needs an expiry date.'); return; }
    if (onPaper && !writing && !form.paperLocation.trim()) { setError('Enter where the paper original is kept.'); return; }
    if (!form.title.trim())  { setPart('details'); setError('Document title is required.'); return; }
    if (!onPaper && file && file.size > MAX_MB * 1024 * 1024) { setError(`This file is too large. Files can be up to ${MAX_MB} MB.`); return; }
    if (form.accessLevel === 'RESTRICTED' && !form.department.trim()) {
      setError('A restricted document needs a department: only that department can open it.'); return;
    }
    setUploading(true);
    setError(null);
    const tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean).join(',');
    try {
      if (editing) {
        await updateDocumentApi(editing.id, {
          title: form.title.trim(), description: form.description.trim(), department: form.department.trim(),
          tags, accessLevel: form.accessLevel, changeSummary: form.changeSummary.trim(), isControlled: form.isControlled,
          ownerId: form.owner?.id,
          ...Object.fromEntries(EXTRA.map((k) => [k, form[k].trim()])),
          riskLevel: form.riskLevel || undefined, clearRiskLevel: !form.riskLevel,
          paperLocation: onPaper ? form.paperLocation.trim() : undefined,
          ...Object.fromEntries(DATES.map((k) => [k, form[k] || undefined])),
          clearDates: DATES.filter((k) => !form[k]),
        });
        onUploaded();
        finish();
        return;
      }
      const metadata = {
        title:         form.title.trim(),
        category:      form.category,
        description:   form.description.trim()   || undefined,
        department:    form.department.trim()     || undefined,
        tags:          tags || undefined,
        accessLevel:   form.accessLevel,
        effectiveDate: form.effectiveDate         || undefined,
        reviewDate:    form.reviewDate            || undefined,
        expiryDate:    form.expiryDate            || undefined,
        changeSummary: form.changeSummary.trim()  || undefined,
        isControlled:  form.isControlled,
        ownerId:       isNewVersion ? undefined : form.owner?.id,
        ...Object.fromEntries(EXTRA.map((k) => [k, isNewVersion ? form[k].trim() : (form[k].trim() || undefined)])),
        riskLevel:     form.riskLevel || undefined,
        paperLocation: onPaper && !writing ? form.paperLocation.trim() : undefined,
        temporary: form.temporary || undefined,
        reservedNumber: (!isNewVersion && form.reservedNumber) || undefined,
        changeRequestIds: requests.map((c) => c.id),
        majorVersion: (isNewVersion && major) || undefined,
        allowDuplicate,
      };
      if (writing) {
        const data = { details: metadata, sections: fromSections(sections) };
        await (isNewVersion ? writeNewVersionApi(newVersionFor, data) : writeDocumentApi(data));
        onUploaded();
        finish();
        return;
      }
      const fd = new FormData();
      if (!onPaper && file) fd.append('file', file);
      fd.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));

      if (isNewVersion) {
        await uploadNewVersionApi(newVersionFor.id, fd);
      } else {
        await uploadDocumentApi(fd);
      }
      onUploaded();
      finish();
    } catch (err) {
      if (err.response?.status === 409 && !editing) { setDuplicate(err.response.data?.message); return; }
      setError(err.response?.data?.message || (editing ? 'The changes were not saved.' : writing ? 'The document was not saved.' : 'Upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth={writing ? 'lg' : 'md'} fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {editing ? 'Edit draft'
          : corrected ? `Corrected version — ${newVersionFor.title}`
          : isNewVersion ? `New Version — ${newVersionFor?.title}`
          : writing ? 'Write document' : 'Upload Document'}
        {editing && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
            {editing.docNumber} · v{editing.version}{editing.originalFilename ? ` · ${editing.originalFilename}` : ''}
          </Typography>
        )}
        {isNewVersion && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
            {corrected ? 'Returned' : 'Current'}: v{newVersionFor?.version} · {newVersionFor?.docNumber}
          </Typography>
        )}
      </DialogTitle>

      <DialogContent dividers sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {duplicate && (
          <Alert severity="warning" sx={{ mb: 2 }}
                 action={<Button color="inherit" size="small" disabled={uploading} onClick={() => handleUpload(true)}>{writing ? 'Save anyway' : 'Upload anyway'}</Button>}>{duplicate}</Alert>
        )}
        {corrected && newVersionFor.rejectionReason && (
          <Alert severity="warning" sx={{ mb: 2 }}><strong>What needs to change:</strong> {newVersionFor.rejectionReason}</Alert>
        )}
        {newVersionFor?.status === 'EFFECTIVE' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            v{newVersionFor.version} stays effective until the new version replaces it.
          </Alert>
        )}

        {request && !isNewVersion && <Alert severity="info" sx={{ mb: 2 }}>For request {request.number}: {request.reason}</Alert>}
        {!editing && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
            <Segmented ariaLabel="Where the text comes from" size="sm" value={writing ? 'write' : 'file'} onChange={(v) => { setWriting(v === 'write'); setPart('details'); setError(null); setDuplicate(null); }}
                       options={[{ value: 'file', label: 'Upload a file' }, { value: 'write', label: 'Write it here' }]} />
            {writing && <Typography variant="body2" color="text.secondary">The PDF is made from your text, with the design of the PDF templates.</Typography>}
          </Box>
        )}
        {writing && (
          <Tabs value={part} onChange={(_, v) => setPart(v)} sx={{ mb: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Tab value="details" label="1. Details" /><Tab value="text" label="2. Text" />
          </Tabs>
        )}
        {writing && part === 'text' && <SectionsEditor sections={sections} onChange={(v, byHand = true) => { if (byHand) setTouched(true); setSections(v); }} />}
        <Grid container spacing={2} sx={{ display: writing && part === 'text' ? 'none' : undefined }}>
          {accepted.length > 0 && isNewVersion && (
            <Grid item xs={12}>
              <Autocomplete multiple disableCloseOnSelect size="small" options={accepted} value={requests} onChange={(_, v) => setRequests(v)}
                            getOptionLabel={(c) => c.number} isOptionEqualToValue={(a, b) => a.id === b.id}
                            renderOption={(props, c) => <li {...props} key={c.id}>{c.number}: {c.reason}</li>}
                            renderInput={(p) => <TextField {...p} label="Change requests this version carries out" />} />
            </Grid>
          )}
          {/* Title */}
          <Grid item xs={12}>
            <TextField
              label="Document Title" required fullWidth size="small"
              value={form.title} onChange={set('title')}
            />
          </Grid>

          {/* Category + Access Level */}
          <Grid item xs={6}>
            <TextField
              label="Category" select required fullWidth size="small" disabled={!!source}
              helperText={editing ? 'Part of the document number, so it stays.' : undefined}
              value={types.length ? form.category : ''} onChange={set('category')}
            >
              {types.filter((t) => t.active || t.code === form.category).map((t) => (
                <MenuItem key={t.code} value={t.code}>{t.name}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={6}>
            <TextField
              label="Access Level" select fullWidth size="small" disabled={isNewVersion}
              value={form.accessLevel} onChange={set('accessLevel')}
            >
              {ACCESS_LEVELS.map(({ value, label }) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
          </Grid>

          {!source && numbers.some((n) => n.category === form.category) && (
            <Grid item xs={12}>
              <TextField select label="Document number" fullWidth size="small" value={form.reservedNumber} onChange={set('reservedNumber')} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                <MenuItem value="">Next free number</MenuItem>
                {numbers.filter((n) => n.category === form.category).map((n) => <MenuItem key={n.number} value={n.number}>{n.number}, reserved for {n.purpose}</MenuItem>)}
              </TextField>
            </Grid>
          )}
          {external && (
            <>
              <Grid item xs={6}><TextField label="Publisher" fullWidth size="small" value={form.publisher} onChange={set('publisher')} inputProps={{ maxLength: 150 }} placeholder="ICH, EMA, supplier" /></Grid>
              <Grid item xs={6}><TextField label="Edition" fullWidth size="small" value={form.edition} onChange={set('edition')} inputProps={{ maxLength: 100 }} placeholder="Revision 1, 2023" /></Grid>
              <Grid item xs={12}><TextField label="Link" fullWidth size="small" value={form.sourceLink} onChange={set('sourceLink')} inputProps={{ maxLength: 500 }} placeholder="https://"
                                            helperText="With a link, a file is optional." /></Grid>
            </>
          )}

          {/* Department + Tags */}
          <Grid item xs={6}>
            <Autocomplete
              freeSolo options={departments} size="small" fullWidth disabled={isNewVersion}
              inputValue={form.department}
              onInputChange={(_, v) => setForm((f) => ({ ...f, department: v || '' }))}
              renderInput={(p) => (
                <TextField {...p} label="Department"
                           required={form.accessLevel === 'RESTRICTED' || needs('department')} />
              )}
            />
          </Grid>
          <Grid item xs={6}>
            <TextField
              label="Tags (comma-separated)" required={needs('tags')} fullWidth size="small"
              value={form.tags} onChange={set('tags')}
              placeholder="quality, sop, production"
            />
          </Grid>

          {/* Owner */}
          {!isNewVersion && (
            <Grid item xs={12}>
              <PeoplePicker label="Owner" options={people} value={form.owner}
                            onChange={(owner) => setForm((f) => ({ ...f, owner }))}
                            helperText="Looks after the document and its periodic review. Empty: the person who uploaded it." />
            </Grid>
          )}

          {/* More details */}
          <Grid item xs={6}>
            <TextField label="Site" required={needs('site')} fullWidth size="small" value={form.site} onChange={set('site')} inputProps={{ maxLength: 150 }} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Process" required={needs('process')} fullWidth size="small" value={form.process} onChange={set('process')} inputProps={{ maxLength: 150 }} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Risk level" select required={needs('riskLevel')} fullWidth size="small" value={form.riskLevel} onChange={set('riskLevel')}>
              <MenuItem value="">Not set</MenuItem>
              {RISK_LEVELS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={6}>
            <TextField label="Retention category" required={needs('retentionCategory')} fullWidth size="small" value={form.retentionCategory}
                       onChange={set('retentionCategory')} inputProps={{ maxLength: 100 }} placeholder="Batch records, 7 years" />
          </Grid>

          {/* Dates */}
          <Grid item xs={4}>
            <TextField
              label="Effective Date" type="date" fullWidth size="small"
              InputLabelProps={{ shrink: true }}
              value={form.effectiveDate} onChange={set('effectiveDate')}
            />
          </Grid>
          <Grid item xs={4}>
            <TextField
              label="Review Date" type="date" fullWidth size="small" required={needs('reviewDate')}
              helperText={type?.reviewMonths && !form.reviewDate ? `Empty: ${type.reviewMonths} months after it is effective` : undefined}
              InputLabelProps={{ shrink: true }}
              value={form.reviewDate} onChange={set('reviewDate')}
            />
          </Grid>
          <Grid item xs={4}>
            <TextField
              label="Expiry Date" required={needs('expiryDate') || form.temporary} type="date" fullWidth size="small"
              InputLabelProps={{ shrink: true }}
              value={form.expiryDate} onChange={set('expiryDate')}
            />
          </Grid>

          {/* Description */}
          <Grid item xs={12}>
            <TextField
              label="Description" required={needs('description')} fullWidth size="small" multiline rows={2}
              value={form.description} onChange={set('description')}
            />
          </Grid>

          {/* Change Summary */}
          <Grid item xs={12}>
            <TextField
              label="Change Summary" fullWidth size="small" multiline rows={2}
              value={form.changeSummary} onChange={set('changeSummary')}
              placeholder="Describe what changed in this version"
            />
          </Grid>

          {isNewVersion && !corrected && newVersionFor.majorVersions && (
            <Grid item xs={12}>
              <FormControlLabel control={<Switch size="small" checked={major} onChange={(e) => setMajor(e.target.checked)} />}
                                label={<Typography variant="body2">This is a big change <Box component="span" sx={{ color: 'text.secondary', fontSize: 12 }}>(the next version is a full number, like 2.0)</Box></Typography>} />
            </Grid>
          )}

          {/* Controlled toggle */}
          <Grid item xs={12}>
            <FormControlLabel
              control={
                <Switch
                  checked={form.isControlled}
                  onChange={(e) => setForm((f) => ({ ...f, isControlled: e.target.checked }))}
                  size="small"
                  disabled={isNewVersion}
                />
              }
              label={
                <Box>
                  <Typography variant="body2" component="span">
                    Controlled Document
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 0.75 }}>
                    (readers confirm that they read it)
                  </Typography>
                </Box>
              }
            />
          </Grid>

          {!source && !external && (
            <Grid item xs={12}>
              <FormControlLabel control={<Switch size="small" checked={form.temporary} onChange={(e) => setForm((f) => ({ ...f, temporary: e.target.checked }))} />}
                                label={<Typography variant="body2">Temporary instruction <Box component="span" sx={{ color: 'text.secondary', fontSize: 12 }}>(becomes obsolete by itself on its expiry date)</Box></Typography>} />
            </Grid>
          )}

          {/* File drop zone */}
          {!writing && <Grid item xs={12}>
            {!editing && (
              <FormControlLabel sx={{ mb: 1 }}
                control={<Switch size="small" checked={onPaper} onChange={(e) => setOnPaper(e.target.checked)} />}
                label={<Typography variant="body2">There is no file: the original is on paper</Typography>} />
            )}
            {!source && !onPaper && !file && templates.some((t) => !t.category || t.category === form.category) && (
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1 }}>
                <Typography variant="body2" color="text.secondary">Not written yet? Start from a template:</Typography>
                {templates.filter((t) => !t.category || t.category === form.category).map((t) => <Button key={t.id} size="small" variant="outlined" onClick={() => takeTemplate(t)}>{t.name}</Button>)}
              </Box>
            )}
            {onPaper ? (
              <TextField label="Where the paper original is kept" required fullWidth size="small" value={form.paperLocation}
                         onChange={set('paperLocation')} inputProps={{ maxLength: 300 }} placeholder="Archive room, shelf 4" />
            ) : !editing && <FileDropZone file={file} onChange={setFile} />}
          </Grid>}
        </Grid>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={uploading}>Cancel</Button>
        {writing && (
          <Button variant="outlined" disabled={uploading} onClick={() => {
            const problem = sectionsProblem(sections); setError(problem);
            if (!problem) setPreview({ newVersionOf: sourceId, title: form.title, category: form.category, department: form.department, sections: fromSections(sections) });
          }}>Preview PDF</Button>
        )}
        {writing && part === 'details' ? <Button variant="contained" onClick={() => setPart('text')}>Next: text</Button> : <Button
          variant="contained"
          onClick={() => handleUpload()}
          disabled={uploading}
          startIcon={uploading ? <CircularProgress size={16} /> : editing || writing ? null : <UploadIcon />}
        >
          {writing ? (uploading ? 'Saving…' : 'Save as draft') : editing ? (uploading ? 'Saving…' : 'Save changes') : uploading
            ? 'Uploading…'
            : corrected ? 'Upload Corrected Version'
            : isNewVersion ? 'Upload New Version' : 'Upload Document'}
        </Button>}
      </DialogActions>
      <PdfPreview request={preview} onClose={() => setPreview(null)} />
    </Dialog>
  );
};

export default UploadDocumentDialog;
