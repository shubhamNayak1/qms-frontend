import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, List, ListItemButton,
  ListItemText, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import {
  addChangeFilesApi, answerChangeApi, askAboutChangeApi, deferChangeApi, getChangeFileApi, saveDocumentDownload, assessChangeApi, cancelChangeApi, cancelNumberApi, changeOwnersApi, decideChangeApi, finishChangeActionApi, finishChangeApi, getChangeApi,
  getDmsPeopleApi, getDocumentsApi, getNumbersApi, getWithoutOwnerApi, raiseChangeApi, reserveNumberApi,
} from '../../api/dmsApi';
import { listDepartmentsApi } from '../../api/orgApi';
import { formatDate } from '../../utils/helpers';
import { FILE_ACCEPT } from './FileDropZone';
import PeoplePicker from './PeoplePicker';
import { fmtDocDate } from './DmsViews';
import { categoryLabel, useDocTypes } from './docTypes';

export const CHANGE_KINDS = { NEW: 'New document', CHANGE: 'Change', RETIRE: 'Retire' };
const STATUS = {
  OPEN:      { label: 'Waiting for decision', bg: '#FEF3C7', fg: '#92400E' },
  INFO:      { label: 'More information needed', bg: '#FFEDD5', fg: '#9A3412' },
  DEFERRED:  { label: 'Put off',              bg: '#EDE9FE', fg: '#5B21B6' },
  ACCEPTED:  { label: 'In work',              bg: '#DBEAFE', fg: '#1E40AF' },
  DONE:      { label: 'Done',                 bg: '#D1FAE5', fg: '#065F46' },
  DECLINED:  { label: 'Declined',             bg: '#FEE2E2', fg: '#991B1B' },
  CANCELLED: { label: 'Cancelled',            bg: '#F3F4F6', fg: '#6B7280' },
};
export const CHANGE_CATEGORIES = { CORRECTION: 'Correction', PROCESS: 'Process change', REGULATORY: 'Regulatory update', REVIEW: 'Periodic review finding',
  ADMINISTRATIVE: 'Administrative update', OTHER: 'Other' };
export const UrgentChip = () => <Chip size="small" label="Urgent" sx={{ bgcolor: '#FEE2E2', color: '#991B1B', fontWeight: 600, borderRadius: 1 }} />;
export const ChangeChip = ({ change }) => {
  const m = STATUS[change.status];
  return <Chip size="small" label={m.label} sx={{ bgcolor: m.bg, color: m.fg, fontWeight: 600, borderRadius: 1 }} />;
};

const today = () => new Date().toLocaleDateString('en-CA');
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA'); };

/** Runs a save and keeps its error for the dialog. */
const useSave = (key) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setError(null); }, [key]);
  const run = async (work) => {
    setBusy(true); setError(null);
    try { await work(); return true; } catch (err) { setError(err.response?.data?.message || 'This was not saved.'); return false; } finally { setBusy(false); }
  };
  return { busy, error, run };
};

const sizeOf = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Files chosen for a request but not sent yet. */
const FilePick = ({ files, onChange, disabled }) => {
  const input = useRef();
  const add = (e) => { const more = [...e.target.files]; e.target.value = ''; onChange([...files, ...more]); };
  return (
    <Box>
      <Button size="small" variant="outlined" onClick={() => input.current?.click()} disabled={disabled}>Add files</Button>
      <input ref={input} type="file" hidden multiple accept={FILE_ACCEPT} onChange={add} />
      {files.length > 0 && (
        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mt: 1 }}>
          {files.map((f, i) => <Chip key={`${f.name}${i}`} size="small" label={`${f.name} (${sizeOf(f.size)})`} onDelete={disabled ? undefined : () => onChange(files.filter((_, n) => n !== i))} />)}
        </Box>
      )}
      {filesProblem(files) && <Typography variant="caption" color="error">{filesProblem(files)}</Typography>}
    </Box>
  );
};

/** One request carries everything, so its size counts together. */
const filesProblem = (files) => (files.length > 20 ? 'Add up to 20 files.'
  : files.reduce((n, f) => n + f.size, 0) > 48 * 1024 * 1024 ? 'Together the files can have up to 48 MB. Send the others afterwards.' : null);

/** Finds a document by title or number. */
export const DocumentPicker = ({ value, onChange, status = 'EFFECTIVE', ...field }) => {
  const [text, setText] = useState('');
  const [options, setOptions] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => getDocumentsApi({ size: 20, ...(status && { status }), ...(text && text !== value?.title && { search: text }) })
      .then(({ data }) => setOptions(data?.data?.content || [])).catch(() => setOptions([])), 250);
    return () => clearTimeout(t);
  }, [text, status, value]);
  return (
    <Autocomplete size="small" fullWidth options={options} value={value} onChange={(_, v) => onChange(v)} onInputChange={(_, v) => setText(v)}
                  filterOptions={(o) => o} getOptionLabel={(d) => d.title || ''} isOptionEqualToValue={(a, b) => a.id === b.id}
                  renderOption={(props, d) => (
                    <li {...props} key={d.id}><Box><Typography variant="body2">{d.title}</Typography>
                      <Typography variant="caption" color="text.secondary">{d.docNumber} · v{d.version}</Typography></Box></li>)}
                  renderInput={(p) => <TextField {...p} {...field} />} />
  );
};

/** Ask for a new document, or for a change to `doc` (or to one that is chosen here). */
export const AskChangeDialog = ({ open, doc, onClose, onDone }) => {
  const [kind, setKind] = useState('CHANGE');
  const [chosen, setChosen] = useState(null);
  const [form, setForm] = useState({ title: '', reason: '', wantedBy: '', category: '', urgent: false });
  const [files, setFiles] = useState([]);
  const { busy, error, run } = useSave(open);
  useEffect(() => { if (open) { setKind('CHANGE'); setChosen(doc || null); setForm({ title: '', reason: '', wantedBy: '', category: '', urgent: false }); setFiles([]); } }, [open, doc]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = () => run(async () => {
    const { data } = await raiseChangeApi({ kind, documentId: kind === 'CHANGE' ? chosen.id : undefined, title: kind === 'NEW' ? form.title.trim() : undefined,
      reason: form.reason.trim(), wantedBy: form.wantedBy || undefined,
      category: form.category, urgent: form.urgent }, files);
    onClose(); onDone(`Request ${data?.data?.number} sent.`);
  });
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Ask for a change</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {doc ? <Typography variant="body2"><strong>{doc.docNumber}</strong> v{doc.version} · {doc.title}</Typography> : (
          <>
            <ToggleButtonGroup exclusive size="small" fullWidth value={kind} onChange={(_, v) => v && setKind(v)} aria-label="Kind of request">
              <ToggleButton value="CHANGE">Change a document</ToggleButton>
              <ToggleButton value="NEW">New document</ToggleButton>
            </ToggleButtonGroup>
            {kind === 'NEW' ? <TextField label="Title of the new document" size="small" required value={form.title} onChange={set('title')} inputProps={{ maxLength: 300 }} />
              : <DocumentPicker label="Document" required value={chosen} onChange={setChosen} />}
          </>
        )}
        <TextField label={kind === 'NEW' ? 'Why it is needed' : 'What should change, and why'} size="small" required multiline rows={4}
                   value={form.reason} onChange={set('reason')} inputProps={{ maxLength: 2000 }} />
        <TextField select label="Category" size="small" required value={form.category} onChange={set('category')}>
          {Object.entries(CHANGE_CATEGORIES).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
        </TextField>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField label="Needed by" type="date" size="small" value={form.wantedBy} onChange={set('wantedBy')} InputLabelProps={{ shrink: true }} inputProps={{ min: today() }} sx={{ flex: 1 }} />
          <FormControlLabel control={<Checkbox size="small" checked={form.urgent} onChange={(e) => setForm((f) => ({ ...f, urgent: e.target.checked }))} />} label="Urgent" />
        </Box>
        <FilePick files={files} onChange={setFiles} disabled={busy} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !form.reason.trim() || !form.category || !!filesProblem(files) || (kind === 'NEW' ? !form.title.trim() : !chosen)}>Send request</Button>
      </DialogActions>
    </Dialog>
  );
};

const Line = ({ label, children }) => children ? (
  <Typography variant="body2"><Box component="span" sx={{ color: 'text.secondary' }}>{label}: </Box>{children}</Typography>
) : null;

const blank = (i) => ({ ...i, action: i.action || '', person: i.responsibleId ? { id: i.responsibleId, name: i.responsibleName } : null, dueOn: i.dueOn || '' });

/** One area of the impact assessment. */
const Area = ({ item, editable, people, onChange, onFinish, busy }) => {
  const [note, setNote] = useState(null);
  const locked = !editable || !!item.doneAt;
  if (locked) {
    return (
      <Box sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
          <Typography variant="body2" fontWeight={600}>{item.area}</Typography>
          <Typography variant="body2" color={item.overdue ? 'error' : 'text.secondary'} noWrap>
            {item.affected == null ? 'Not answered' : !item.affected ? 'Not affected' : item.doneAt ? 'Done' : `Due ${fmtDocDate(item.dueOn)}`}
          </Typography>
        </Box>
        {item.affected && <Typography variant="body2">{item.action} <Box component="span" sx={{ color: 'text.secondary' }}>· {item.responsibleName}</Box></Typography>}
        {item.doneAt && <Typography variant="caption" color="text.secondary">Finished by {item.doneByName}, {formatDate(item.doneAt)}{item.doneNote ? `: ${item.doneNote}` : ''}</Typography>}
        {item.mayFinish && (note === null ? <Button size="small" onClick={() => setNote('')}>Mark as finished</Button> : (
          <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
            <TextField size="small" fullWidth label="Remark (optional)" value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 500 }} />
            <Button size="small" variant="contained" disabled={busy} onClick={() => onFinish(item.id, note.trim())}>Finish</Button>
          </Box>
        ))}
      </Box>
    );
  }
  const set = (patch) => onChange({ ...item, ...patch });
  return (
    <Box sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {item.id ? <Typography variant="body2" sx={{ flex: 1 }}>{item.area}</Typography>
          : <TextField size="small" fullWidth label="Area" value={item.area} onChange={(e) => set({ area: e.target.value })} inputProps={{ maxLength: 150 }} />}
        <ToggleButtonGroup exclusive size="small" value={item.affected ?? null} onChange={(_, v) => v !== null && set({ affected: v })} aria-label={`Affected: ${item.area}`}>
          <ToggleButton value={false} sx={{ px: 1.5, py: 0.25, whiteSpace: 'nowrap' }}>Not affected</ToggleButton>
          <ToggleButton value sx={{ px: 1.5, py: 0.25 }}>Affected</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      {item.affected && (
        <Box sx={{ display: 'grid', gap: 1, mt: 1, gridTemplateColumns: { xs: '1fr', sm: '1.5fr 1fr 150px' } }}>
          <TextField size="small" label="What must be done" required value={item.action} onChange={(e) => set({ action: e.target.value })} inputProps={{ maxLength: 500 }} />
          <PeoplePicker label="By whom" required options={people} value={item.person} onChange={(person) => set({ person })} />
          <TextField size="small" label="Until" required type="date" value={item.dueOn} onChange={(e) => set({ dueOn: e.target.value })} InputLabelProps={{ shrink: true }} />
        </Box>
      )}
    </Box>
  );
};

const STEPS = { ASKED: 'Asked', QUESTION: 'More information needed', ANSWERED: 'Answered', DEFERRED: 'Put off', RESUMED: 'Back for a decision', FILE: 'Files added',
  ACCEPTED: 'Accepted', DECLINED: 'Declined', DONE: 'Done', CANCELLED: 'Cancelled' };
const DEPENDS = { PARENT: 'belongs under it', FORM: 'uses it as a form', REFERENCE: 'refers to it', TEMPORARY: 'temporary instruction for it' };

/** Everything about one request: impact, decision, actions and how it ended. */
export const ChangeDialog = ({ id, onClose, onChanged, onOpenDoc, onUpload }) => {
  const [c, setC] = useState(null);
  const [items, setItems] = useState([]);
  const [people, setPeople] = useState([]);
  const [ask, setAsk] = useState(null);     // key of ASK, once chosen
  const [note, setNote] = useState('');
  const [until, setUntil] = useState('');
  const [more, setMore] = useState({ steps: [], files: [], dependents: [] });
  const [added, setAdded] = useState([]);
  const { busy, error, run } = useSave(id);
  const [failed, setFailed] = useState(null);
  const show = useCallback((detail) => {
    const v = detail?.request || null;
    setMore({ steps: detail?.steps || [], files: detail?.files || [], dependents: detail?.dependents || [] });
    setAdded([]); setUntil(''); setC(v); setItems((v?.items || []).map(blank)); setAsk(null); setNote('');
  }, []);
  useEffect(() => {
    show(null); setFailed(null);
    if (id) getChangeApi(id).then(({ data }) => show(data?.data)).catch((err) => setFailed(err.response?.data?.message || 'The request could not be loaded.'));
  }, [id, show]);
  const can = (k) => !!c?.actions.includes(k);
  const assess = can('assess');
  useEffect(() => { if (assess) getDmsPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {}); }, [assess]);

  const same = (a, b) => ['area', 'affected', 'action', 'dueOn'].every((k) => (a[k] ?? '') === (b[k] ?? '')) && (a.person?.id ?? null) === (b.person?.id ?? null);
  const before = (c?.items || []).map(blank);
  const dirty = items.length !== before.length || items.some((i, n) => !same(i, before[n]));
  const send = (call, text) => run(async () => {
    await call(); onChanged(text);
    const { data } = await getChangeApi(id); show(data?.data);
  });
  const openFile = (f) => run(async () => { saveDocumentDownload(await getChangeFileApi(f.id), f.name); });
  const saveImpact = () => send(() => assessChangeApi(id, items.filter((i) => !i.doneAt).map((i) => ({
    id: i.id, area: i.area, affected: i.affected ?? null, action: i.action, responsibleId: i.person?.id, dueOn: i.dueOn || undefined }))), 'Assessment saved.');
  const ASK = {
    accept:  { label: 'Accept',  field: 'Remark (optional)', go: () => send(() => decideChangeApi(id, true, note.trim()), c.kind === 'RETIRE' ? 'The document is obsolete.' : 'Request accepted.') },
    decline: { label: 'Decline', field: 'Why is it declined?', needed: true, color: 'error', go: () => send(() => decideChangeApi(id, false, note.trim()), 'Request declined.') },
    question: { label: 'Ask for information', field: 'What do you need to know?', needed: true, go: () => send(() => askAboutChangeApi(id, note.trim()), 'Question sent.') },
    answer:  { label: 'Send answer', field: 'Your answer', needed: true, go: () => send(() => answerChangeApi(id, note.trim()), 'Answer sent.') },
    defer:   { label: 'Put off', field: 'Why does it have to wait?', needed: true, date: true, go: () => send(() => deferChangeApi(id, until, note.trim()), 'Request put off.') },
    finish:  { label: 'Close as done', field: 'How was it done?', needed: true, go: () => send(() => finishChangeApi(id, note.trim()), 'Request closed.') },
    cancel:  { label: 'Cancel request', field: 'Reason', needed: true, color: 'error', go: () => send(() => cancelChangeApi(id, note.trim()), 'Request cancelled.') },
  };
  const a = ASK[ask];
  const question = c?.status === 'INFO' ? [...more.steps].reverse().find((s) => s.action === 'QUESTION') : null;

  return (
    <Dialog open={!!id} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        {c ? <>{c.number}<ChangeChip change={c} />{c.urgent && <UrgentChip />}</> : 'Change request'}
      </DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {(error || failed) && <Alert severity="error">{error || failed}</Alert>}
        {!c && !failed && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
        {c && (
          <>
            {question && <Alert severity="warning"><strong>{question.byName} asks:</strong> {question.note}</Alert>}
            {c.status === 'DEFERRED' && <Alert severity="info">Put off until {fmtDocDate(c.deferredUntil)}. It can also be decided earlier.</Alert>}
            <Box sx={{ display: 'grid', gap: 0.5 }}>
              <Typography variant="subtitle1" fontWeight={700}>{CHANGE_KINDS[c.kind]}: {c.title}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 0.5 }}>{c.reason}</Typography>
              <Line label="Document">{c.docNumber && (c.currentId || c.documentId
                ? <Button size="small" sx={{ p: 0, minWidth: 0, verticalAlign: 'baseline' }} onClick={() => onOpenDoc(c.documentVersion ? c.documentId : c.currentId)}>{c.docNumber}{c.documentVersion ? ` v${c.documentVersion}` : ''}</Button> : c.docNumber)}</Line>
              <Line label="Category">{CHANGE_CATEGORIES[c.category]}</Line>
              <Line label="Asked by">{c.requestedByName}, {formatDate(c.requestedAt)}</Line>
              <Line label="Needed by">{c.wantedBy && fmtDocDate(c.wantedBy)}</Line>
              <Line label={c.status === 'DECLINED' ? 'Declined by' : 'Accepted by'}>{c.decidedByName && `${c.decidedByName}, ${formatDate(c.decidedAt)}${c.decisionNote ? `: ${c.decisionNote}` : ''}`}</Line>
              <Line label="Closed">{c.closedAt && `${formatDate(c.closedAt)} by ${c.closedByName}: ${c.closingNote}`}</Line>
            </Box>
            {(more.files.length > 0 || can('attach')) && (
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Files</Typography>
                {more.files.map((f) => (
                  <Box key={f.id} sx={{ py: 0.25 }}>
                    <Button size="small" sx={{ p: 0, minWidth: 0, textTransform: 'none' }} onClick={() => openFile(f)} disabled={busy}>{f.name}</Button>
                    <Typography variant="caption" color="text.secondary"> · {sizeOf(f.size)} · {f.addedByName}, {formatDate(f.addedAt)}</Typography>
                  </Box>
                ))}
                {can('attach') && (
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 0.5 }}>
                    <FilePick files={added} onChange={setAdded} disabled={busy} />
                    {added.length > 0 && <Button size="small" variant="contained" disabled={busy || !!filesProblem(added)} onClick={() => send(() => addChangeFilesApi(c, added), 'Files added.')}>Save files</Button>}
                  </Box>
                )}
              </Box>
            )}
            {more.dependents.length > 0 && (
              <Box>
                <Typography variant="subtitle2">Documents that depend on this one</Typography>
                <Typography variant="caption" color="text.secondary">Their owners are asked to check them once this change is in use.</Typography>
                {more.dependents.map((d) => (
                  <Box key={`${d.kind}${d.docNumber}`} sx={{ py: 0.5 }}>
                    <Button size="small" sx={{ p: 0, minWidth: 0, textTransform: 'none', textAlign: 'left' }} disabled={!d.id} onClick={() => onOpenDoc(d.id)}>{d.docNumber} v{d.version}, {d.title}</Button>
                    <Typography variant="caption" color="text.secondary"> · {DEPENDS[d.kind]}{d.ownerName ? ` · ${d.ownerName}` : ''}</Typography>
                  </Box>
                ))}
              </Box>
            )}
            {items.length > 0 && (
              <Box>
                <Typography variant="subtitle2">Impact assessment</Typography>
                <Typography variant="caption" color="text.secondary">Every area needs an answer before the request is accepted. Actions must be finished before the new version is effective.</Typography>
                {items.map((i, n) => (
                  <Area key={i.id || `new${n}`} item={i} editable={assess} people={people} busy={busy}
                        onChange={(v) => setItems((l) => l.map((x, m) => (m === n ? v : x)))}
                        onFinish={(itemId, text) => send(() => finishChangeActionApi(itemId, text), 'Action finished.')} />
                ))}
                {assess && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                    <Button size="small" onClick={() => setItems((l) => [...l, { area: '', affected: true, action: '', person: null, dueOn: '' }])}>Add area</Button>
                    <Button size="small" variant="outlined" onClick={saveImpact} disabled={busy || !dirty}>Save assessment</Button>
                  </Box>
                )}
              </Box>
            )}
            {c.kind === 'RETIRE' && can('decide') && <Alert severity="warning">Accepting makes the document obsolete at once and recalls its copies.</Alert>}
            {more.steps.length > 0 && !a && (
              <Box>
                <Typography variant="subtitle2">History</Typography>
                {more.steps.map((s, i) => (
                  <Box key={i} sx={{ py: 0.5 }}>
                    <Typography variant="body2"><strong>{STEPS[s.action] || s.action}</strong>{s.note ? `: ${s.note}` : ''}</Typography>
                    <Typography variant="caption" color="text.secondary">{formatDate(s.at)} · {s.byName}</Typography>
                  </Box>
                ))}
              </Box>
            )}
            {a?.date && <TextField label="Decide again on" type="date" size="small" required value={until} onChange={(e) => setUntil(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ min: tomorrow() }} />}
            {a && <TextField label={a.field} required={a.needed} size="small" fullWidth multiline rows={2} autoFocus value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} />}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap' }}>
        {a ? (
          <>
            <Button onClick={() => { setAsk(null); setNote(''); }} disabled={busy}>Back</Button>
            <Button variant="contained" color={a.color || 'primary'} onClick={a.go} disabled={busy || (a.needed && !note.trim()) || (a.date && !until)}>{a.label}</Button>
          </>
        ) : (
          <>
            {can('cancel') && <Button color="error" onClick={() => setAsk('cancel')} disabled={busy}>Cancel request</Button>}
            <Box sx={{ flex: 1 }} />
            <Button onClick={onClose} disabled={busy}>Close</Button>
            {can('finish') && <Button onClick={() => setAsk('finish')} disabled={busy}>Close as done</Button>}
            {can('upload') && <Button variant="contained" onClick={() => onUpload(c)} disabled={busy}>{c.kind === 'NEW' ? 'Upload document' : 'Upload new version'}</Button>}
            {can('answer') && <Button variant="contained" onClick={() => setAsk('answer')} disabled={busy}>Answer</Button>}
            {can('decide') && c.status !== 'INFO' && <Button onClick={() => setAsk('question')} disabled={busy}>Ask for information</Button>}
            {can('decide') && c.status !== 'DEFERRED' && <Button onClick={() => setAsk('defer')} disabled={busy}>Put off</Button>}
            {can('decide') && <Button color="error" onClick={() => setAsk('decline')} disabled={busy}>Decline</Button>}
            {can('decide') && <Button variant="contained" onClick={() => setAsk('accept')} disabled={busy || dirty || !!c.problem} title={dirty ? 'Save the assessment first' : c.problem || undefined}>Accept</Button>}
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

const NUMBER = { RESERVED: 'Reserved', USED: 'Used', CANCELLED: 'Cancelled' };

/** Numbers set aside for documents that do not exist yet. */
export const NumbersDialog = ({ open, canReserve, onClose }) => {
  const types = useDocTypes();
  const [rows, setRows] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({ category: '', department: '', purpose: '' });
  const [cancel, setCancel] = useState(null);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useSave(open);
  const load = () => getNumbersApi().then(({ data }) => setRows(data?.data || [])).catch(() => setRows([]));
  useEffect(() => {
    if (!open) return;
    setForm({ category: '', department: '', purpose: '' }); setCancel(null); load();
    listDepartmentsApi().then(({ data }) => setDepartments((data?.data || []).map((d) => d.name).filter(Boolean))).catch(() => {});
  }, [open]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const reserve = () => run(async () => { await reserveNumberApi({ ...form, purpose: form.purpose.trim() }); setForm({ category: '', department: '', purpose: '' }); await load(); });
  const drop = () => run(async () => { await cancelNumberApi(cancel, reason.trim()); setCancel(null); await load(); });
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Reserved numbers</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {canReserve && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
            <TextField select size="small" required label="Type" value={form.category} onChange={set('category')}>
              {types.filter((t) => t.active).map((t) => <MenuItem key={t.code} value={t.code}>{t.name}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Department" value={form.department} onChange={set('department')}>
              <MenuItem value="">None</MenuItem>{departments.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
            <TextField size="small" required label="What it is for" value={form.purpose} onChange={set('purpose')} inputProps={{ maxLength: 300 }} />
            <Button variant="contained" onClick={reserve} disabled={busy || !form.category || !form.purpose.trim()}>Reserve number</Button>
          </Box>
        )}
        <Box>
          {rows?.length === 0 && <Typography variant="body2" color="text.secondary">No number has been reserved yet.</Typography>}
          {(rows || []).map((n) => (
            <Box key={n.number} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 700, flex: 1 }}>{n.number}</Typography>
                <Typography variant="body2" color="text.secondary">{NUMBER[n.status]}</Typography>
                {canReserve && n.status === 'RESERVED' && <Button size="small" color="error" onClick={() => { setCancel(n.number); setReason(''); }}>Cancel</Button>}
              </Box>
              <Typography variant="caption" color="text.secondary">{categoryLabel(n.category)} · {n.purpose} · {n.reservedByName}, {formatDate(n.reservedAt)}{n.cancelReason ? ` · cancelled: ${n.cancelReason}` : ''}</Typography>
              {cancel === n.number && (
                <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                  <TextField size="small" fullWidth required autoFocus label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} helperText="A cancelled number is never given out again." />
                  <Button size="small" color="error" variant="contained" sx={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }} onClick={drop} disabled={busy || !reason.trim()}>Cancel number</Button>
                </Box>
              )}
            </Box>
          ))}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Close</Button></DialogActions>
    </Dialog>
  );
};

/** Documents whose owner is not an active user any more, handed over together. */
export const OwnerlessDialog = ({ open, onClose, onDone }) => {
  const [rows, setRows] = useState(null);
  const [picked, setPicked] = useState([]);
  const [people, setPeople] = useState([]);
  const [owner, setOwner] = useState(null);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setRows(null); setOwner(null); setReason('');
    getWithoutOwnerApi().then(({ data }) => { setRows(data?.data || []); setPicked((data?.data || []).map((d) => d.id)); }).catch(() => setRows([]));
    getDmsPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {});
  }, [open]);
  const toggle = (docId) => setPicked((p) => (p.includes(docId) ? p.filter((x) => x !== docId) : [...p, docId]));
  const save = () => run(async () => {
    const { data } = await changeOwnersApi({ ids: picked, ownerId: owner.id, reason: reason.trim() });
    const { changed, failed } = data.data;
    onClose(); onDone(failed.length ? `${changed} changed, ${failed.length} not: ${failed.join('; ')}` : `${owner.name} now owns ${changed} document${changed === 1 ? '' : 's'}.`);
  });
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Documents without an active owner</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <List dense disablePadding sx={{ maxHeight: 300, overflow: 'auto' }}>
          {(rows || []).map((d) => (
            <ListItemButton key={d.id} onClick={() => toggle(d.id)} disableGutters>
              <Checkbox size="small" checked={picked.includes(d.id)} tabIndex={-1} />
              <ListItemText primary={d.title} secondary={`${d.docNumber} v${d.version} · was ${d.ownerName || 'nobody'}`} />
            </ListItemButton>
          ))}
        </List>
        <PeoplePicker label="New owner" required options={people} value={owner} onChange={setOwner} />
        <TextField label="Reason" required size="small" value={reason} onChange={(e) => setReason(e.target.value)} inputProps={{ maxLength: 1000 }} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !picked.length || !owner || !reason.trim()}>Hand over {picked.length}</Button>
      </DialogActions>
    </Dialog>
  );
};
