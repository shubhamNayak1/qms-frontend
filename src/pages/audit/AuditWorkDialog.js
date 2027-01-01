import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon, AttachFile as FileIcon, ContentCopy as CopyIcon, PictureAsPdf as PdfIcon } from '@mui/icons-material';
import {
  addAuditFileApi, addAuditQuestionsApi, answerAuditQuestionApi, getAuditChecklistApi, getAuditFileApi, getAuditFilesApi,
  getQmsAuditsApi, takeOffAuditQuestionApi,
} from '../../api/auditApi';
import { downloadBlob } from '../../api/qmsReportsApi';
import { formatDateTime } from '../../utils/helpers';
import { ATTACHMENT_ACCEPT, attachmentProblem } from '../qms/qmsConstants';

const ANSWERS = { YES: 'Yes', NO: 'No', NOT_APPLICABLE: 'Not applicable' };
const messageOf = (e) => e.response?.data?.message || 'That did not work. Please try again.';

/** One question with its answer. The answer is saved with the button, so one signature covers answer and remark. */
const Question = ({ no, row, open, answering, busy, onAnswer, onTakeOff }) => {
  const [answer, setAnswer] = useState(row.answer || '');
  const [remark, setRemark] = useState(row.remark || '');
  const [reason, setReason] = useState(null);   // text while it is being taken off
  useEffect(() => { setAnswer(row.answer || ''); setRemark(row.remark || ''); setReason(null); }, [row]);
  const changed = answer !== (row.answer || '') || remark.trim() !== (row.remark || '');
  const incomplete = !answer || (answer === 'NO' && !remark.trim());
  if (row.removedAt) {
    return (
      <Box sx={{ px: 2, py: 1, opacity: 0.6 }}>
        <Typography variant="body2" sx={{ textDecoration: 'line-through' }}>{row.question}</Typography>
        <Typography variant="caption">Taken off by {row.removedByName}: {row.removedReason}</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}><b>{no}.</b> {row.question}</Typography>
      {row.reference && <Typography variant="caption" color="text.secondary">{row.reference}</Typography>}
      {answering ? (
        <Box sx={{ display: 'grid', gap: 1, mt: 1.25, gridTemplateColumns: { xs: '1fr', sm: '170px 1fr auto' }, alignItems: 'start' }}>
          <TextField select size="small" label="Answer" value={answer} onChange={(e) => setAnswer(e.target.value)} inputProps={{ 'aria-label': `Answer to question ${no}` }}>
            {Object.entries(ANSWERS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <TextField size="small" label={answer === 'NO' ? 'What you saw *' : 'Remark'} multiline value={remark} onChange={(e) => setRemark(e.target.value)} />
          <Button size="small" variant="contained" sx={{ mt: 0.4 }} disabled={busy || incomplete || !changed} onClick={() => onAnswer(row.id, { answer, remark: remark.trim() || null })}>Save</Button>
        </Box>
      ) : (row.answer && <Typography variant="body2" sx={{ mt: 0.75 }}><b>{ANSWERS[row.answer]}</b>{row.remark ? `: ${row.remark}` : ''}</Typography>)}
      {row.answeredByName && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>Answered by {row.answeredByName}, {formatDateTime(row.answeredAt)}</Typography>}
      {open && reason === null && <Button size="small" color="error" sx={{ mt: 0.5, ml: -0.5 }} onClick={() => setReason('')}>Take off</Button>}
      {open && reason !== null && (
        <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
          <TextField size="small" autoFocus fullWidth label="Why it is taken off" value={reason} inputProps={{ maxLength: 500 }} onChange={(e) => setReason(e.target.value)} />
          <Button size="small" onClick={() => setReason(null)}>Cancel</Button>
          <Button size="small" color="error" variant="contained" disabled={busy || !reason.trim()} onClick={() => onTakeOff(row.id, reason.trim())}>Take off</Button>
        </Box>
      )}
    </Box>
  );
};

/** Checklist and files of one audit. `canWork`: may add and answer. */
const AuditWorkDialog = ({ audit, canWork, onClose, onReport }) => {
  const [rows, setRows] = useState(null);
  const [files, setFiles] = useState([]);
  const [adding, setAdding] = useState(null);   // { text, reference } or { from }
  const [audits, setAudits] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const picker = useRef(null);
  const id = audit?.id;

  const load = useCallback(() => Promise.all([
    getAuditChecklistApi(id).then(({ data }) => setRows(data?.data || [])),
    getAuditFilesApi(id).then(({ data }) => setFiles(data?.data || [])),
  ]).catch((e) => { setRows((r) => r || []); setError(messageOf(e)); }), [id]);
  useEffect(() => {
    if (!id) return;
    setRows(null); setFiles([]); setAdding(null); setError(null);
    load();
  }, [id, load]);

  const run = async (call) => {
    setBusy(true); setError(null);
    try { await call(); setAdding(null); await load(); }
    catch (e) { if (!e.esignCancelled) setError(messageOf(e)); } finally { setBusy(false); }
  };
  const copyFrom = () => {
    setAdding({ from: null });
    getQmsAuditsApi({ page: 0, size: 200 }).then(({ data }) => setAudits((data?.data?.content || []).filter((a) => a.id !== id))).catch((e) => setError(messageOf(e)));
  };
  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = attachmentProblem(file);
    if (problem) setError(problem); else run(() => addAuditFileApi(id, file));
  };
  const openFile = (f) => getAuditFileApi(id, f.id).then((res) => downloadBlob(res, f.fileName)).catch(() => setError('The file could not be opened.'));

  const open = canWork && ['PLANNED', 'IN_PROGRESS'].includes(audit?.status);
  const active = (rows || []).filter((r) => !r.removedAt);
  const done = active.filter((r) => r.answer).length;
  const lines = (adding?.text || '').split('\n').map((l) => l.trim()).filter(Boolean);

  return (
    <Dialog open={!!audit} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        Checklist and files
        <Typography variant="body2" color="text.secondary">{audit?.recordNumber} · {audit?.title}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {!rows && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
        {rows && (
          <>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Checklist{active.length > 0 && ` · ${done} of ${active.length} answered`}</Typography>
            {audit?.status === 'PLANNED' && active.length > 0 && <Alert severity="info" sx={{ mb: 1.5 }}>The questions can be answered once the audit is started.</Alert>}
            {rows.length === 0 && <Typography variant="body2" color="text.secondary">No questions yet.</Typography>}
            <Stack spacing={1.25}>
              {rows.map((r) => (
                <Question key={r.id} row={r} no={active.indexOf(r) + 1} open={open} answering={open && audit.status === 'IN_PROGRESS'} busy={busy}
                          onAnswer={(q, d) => run(() => answerAuditQuestionApi(q, d))} onTakeOff={(q, text) => run(() => takeOffAuditQuestionApi(q, text))} />
              ))}
            </Stack>
            {open && !adding && (
              <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
                <Button size="small" startIcon={<AddIcon />} onClick={() => setAdding({ text: '', reference: '' })}>Add questions</Button>
                <Button size="small" startIcon={<CopyIcon />} onClick={copyFrom}>Copy from another audit</Button>
              </Box>
            )}
            {open && adding && (
              <Stack spacing={1.5} sx={{ mt: 1.5, p: 2, border: '1px solid', borderColor: 'primary.light', borderRadius: 2 }}>
                {'text' in adding ? (<>
                  <TextField size="small" autoFocus multiline minRows={3} label="Questions, one on each line *" value={adding.text} onChange={(e) => setAdding((a) => ({ ...a, text: e.target.value }))} />
                  <TextField size="small" label="Clause or procedure they come from" value={adding.reference} inputProps={{ maxLength: 200 }} onChange={(e) => setAdding((a) => ({ ...a, reference: e.target.value }))} />
                </>) : (
                  <Autocomplete size="small" options={audits} value={adding.from} onChange={(_, from) => setAdding({ from })} getOptionLabel={(a) => `${a.recordNumber} · ${a.title}`}
                                isOptionEqualToValue={(a, b) => a.id === b.id} renderInput={(p) => <TextField {...p} label="Audit whose questions are taken over" />} />
                )}
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                  <Button size="small" onClick={() => setAdding(null)}>Cancel</Button>
                  <Button size="small" variant="contained" disabled={busy || ('text' in adding ? !lines.length : !adding.from)}
                          onClick={() => run(() => addAuditQuestionsApi(id, 'text' in adding ? { questions: lines.map((question) => ({ question, reference: adding.reference })) } : { fromAuditId: adding.from.id }))}>
                    {'text' in adding && lines.length > 1 ? `Add ${lines.length} questions` : 'Add'}
                  </Button>
                </Box>
              </Stack>
            )}

            <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 3, mb: 1 }}>Files</Typography>
            {files.length === 0 && <Typography variant="body2" color="text.secondary">No files yet.</Typography>}
            {files.map((f) => (
              <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Button size="small" startIcon={<FileIcon />} onClick={() => openFile(f)} sx={{ textTransform: 'none' }}>{f.fileName}</Button>
                <Typography variant="caption" color="text.secondary">{f.uploadedBy}, {formatDateTime(f.uploadedAt)}</Typography>
              </Box>
            ))}
            {canWork && audit?.status !== 'CANCELLED' && (<>
              <input ref={picker} type="file" hidden accept={ATTACHMENT_ACCEPT} onChange={upload} aria-label="File for the audit" />
              <Button size="small" startIcon={<AddIcon />} sx={{ mt: 1 }} disabled={busy} onClick={() => picker.current?.click()}>Add file</Button>
            </>)}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button startIcon={<PdfIcon />} onClick={() => onReport(audit)}>Audit report (PDF)</Button>
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose}>Done</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AuditWorkDialog;
