import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Card, Chip, TextField, Typography } from '@mui/material';
import { Add as AddIcon, AttachFile as FileIcon } from '@mui/icons-material';
import { addEarlierTrainingApi, decideEarlierTrainingApi, getEarlierFileApi, getEarlierTrainingsApi, getPlanPeopleApi } from '../../api/lmsApi';
import { downloadBlob } from '../../api/qmsReportsApi';
import { EmptyState } from '../../components/ui';
import { formatDate } from '../../utils/helpers';
import { useAuth } from '../../store/AuthContext';
import { ATTACHMENT_ACCEPT, attachmentProblem } from '../qms/qmsConstants';
import { FormDialog, Pick, personLabel, programLabel, useList, usePrograms } from './planUi';

const STATUS = { WAITING: ['Waiting', 'warning'], ACCEPTED: ['Accepted', 'success'], REFUSED: ['Refused', 'error'] };
const EMPTY = { programId: null, title: '', provider: '', completedOn: '', validUntil: '', score: '', note: '' };
const today = () => new Date().toLocaleDateString('en-CA');

const AddDialog = ({ open, canPlan, onClose, onDone }) => {
  const { user } = useAuth();
  const programs = usePrograms();
  const [people, setPeople] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const picker = useRef(null);
  useEffect(() => { if (open) { setForm({ ...EMPTY, userId: user?.id }); setFile(null); } }, [open, user?.id]);
  useEffect(() => { if (open && canPlan) getPlanPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {}); }, [open, canPlan]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const own = !canPlan || form.userId === user?.id;
  const save = async () => {
    const problem = file ? attachmentProblem(file) : 'Add the certificate or another proof.';
    if (problem) throw new Error(problem);
    await addEarlierTrainingApi({
      ...form, title: form.programId ? null : form.title, completedOn: form.completedOn || null, validUntil: form.validUntil || null, score: form.score === '' ? null : Number(form.score),
    }, file);
    onClose(); onDone();
  };
  return (
    <FormDialog open={open} title="Add earlier or outside training" maxWidth="md" onClose={onClose} onSave={save}>
      <Typography variant="body2" color="text.secondary">
        For training done at a vendor or an authority, or before this system was used. {own ? 'A training planner checks the entry.' : 'It counts as soon as you save it.'}
      </Typography>
      {canPlan && <Pick label="Person *" options={people} value={form.userId} getLabel={personLabel} onChange={(userId) => setForm((f) => ({ ...f, userId }))} />}
      <Pick label="Course in this system" options={programs.rows} value={form.programId} getLabel={programLabel} onChange={(programId) => setForm((f) => ({ ...f, programId }))}
            helperText="Leave empty if the training is not one of the courses here." />
      {!form.programId && <TextField size="small" label="Name of the training *" value={form.title} inputProps={{ maxLength: 255 }} onChange={set('title')} />}
      <TextField size="small" label="Given by (company, authority or trainer)" value={form.provider} inputProps={{ maxLength: 200 }} onChange={set('provider')} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
        <TextField size="small" type="date" label="Done on *" InputLabelProps={{ shrink: true }} inputProps={{ max: today() }} value={form.completedOn} onChange={set('completedOn')} />
        <TextField size="small" type="date" label="Valid until" InputLabelProps={{ shrink: true }} value={form.validUntil} onChange={set('validUntil')} />
        <TextField size="small" type="number" label="Score in %" inputProps={{ min: 0, max: 100 }} value={form.score} onChange={set('score')} />
      </Box>
      <TextField size="small" multiline minRows={2} label="Note" value={form.note} inputProps={{ maxLength: 900 }} onChange={set('note')} />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <input ref={picker} type="file" hidden accept={ATTACHMENT_ACCEPT} aria-label="Certificate or proof" onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
        <Button variant="outlined" size="small" startIcon={<FileIcon />} onClick={() => picker.current?.click()}>Certificate or proof *</Button>
        <Typography variant="body2" color="text.secondary">{file?.name || 'No file chosen'}</Typography>
      </Box>
    </FormDialog>
  );
};

/** Accept or refuse somebody's entry. */
const DecideDialog = ({ decision, onClose, onDone }) => {
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); }, [decision]);
  const accept = decision?.accept;
  return (
    <FormDialog open={!!decision} title={accept ? 'Accept this training' : 'Refuse this training'} saveLabel={accept ? 'Accept' : 'Refuse'} onClose={onClose}
                onSave={async () => { await decideEarlierTrainingApi(decision.row.id, accept, note); onClose(); onDone(); }}>
      <Typography variant="body2">{decision?.row.userName}: {decision?.row.title}, done on {formatDate(decision?.row.completedOn)}</Typography>
      <TextField size="small" multiline minRows={2} label={accept ? 'Note' : 'Why it is refused *'} value={note} inputProps={{ maxLength: 500 }} onChange={(e) => setNote(e.target.value)} />
    </FormDialog>
  );
};

/** Training from outside or from before this system: everyone sees their own, a planner sees all. */
const EarlierView = ({ canPlan }) => {
  const { user } = useAuth();
  const { rows, error, reload } = useList(getEarlierTrainingsApi);
  const [adding, setAdding] = useState(false);
  const [decision, setDecision] = useState(null);
  const [problem, setProblem] = useState(null);
  const open = (t, f) => getEarlierFileApi(t.id, f.id).then((res) => downloadBlob(res, f.fileName)).catch(() => setProblem('The file could not be opened.'));
  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.5 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add training</Button>
      </Box>
      {(error || problem) && <Alert severity="error" sx={{ mb: 2 }}>{error || problem}</Alert>}
      <Card sx={{ borderRadius: 3 }}>
        {rows?.length === 0 && <EmptyState title="No earlier or outside training" text="Add training done at a vendor or an authority, or before this system was used." />}
        {(rows || []).map((t) => (
          <Box key={t.id} sx={{ display: 'grid', gap: 1.5, px: 2.5, py: 1.5, alignItems: 'center', borderBottom: '1px solid #F1F3F7', gridTemplateColumns: { xs: '1fr', md: '1fr 1.7fr 170px 1.2fr' } }}>
            <Box>
              <Typography variant="body2" fontWeight={600}>{t.userName}</Typography>
              <Typography variant="caption" color="text.secondary">{t.department || '—'}</Typography>
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{t.title}</Typography>
              <Typography variant="caption" color="text.secondary" component="div">{[t.programCode, t.provider, t.score != null && `${t.score}%`, t.note].filter(Boolean).join(' · ')}</Typography>
              {t.files.map((f) => <Button key={f.id} size="small" startIcon={<FileIcon />} sx={{ textTransform: 'none', ml: -0.5 }} onClick={() => open(t, f)}>{f.fileName}</Button>)}
            </Box>
            <Box>
              <Typography variant="body2">Done {formatDate(t.completedOn)}</Typography>
              {t.validUntil && <Typography variant="caption" color={t.validUntil < today() ? 'error.main' : 'text.secondary'}>{t.validUntil < today() ? 'Ran out' : 'Valid until'} {formatDate(t.validUntil)}</Typography>}
            </Box>
            <Box>
              <Chip size="small" label={STATUS[t.status][0]} color={STATUS[t.status][1]} variant="outlined" />
              {t.decidedBy && <Typography variant="caption" color="text.secondary" component="div">{t.decidedBy}, {formatDate(t.decidedAt)}{t.decisionNote ? `: ${t.decisionNote}` : ''}</Typography>}
              {t.status === 'WAITING' && canPlan && t.userId !== user?.id && (
                <Box sx={{ mt: 0.5, display: 'flex', gap: 0.5 }}>
                  <Button size="small" variant="contained" onClick={() => setDecision({ row: t, accept: true })}>Accept</Button>
                  <Button size="small" color="error" onClick={() => setDecision({ row: t, accept: false })}>Refuse</Button>
                </Box>
              )}
            </Box>
          </Box>
        ))}
      </Card>
      <AddDialog open={adding} canPlan={canPlan} onClose={() => setAdding(false)} onDone={reload} />
      <DecideDialog decision={decision} onClose={() => setDecision(null)} onDone={reload} />
    </>
  );
};

export default EarlierView;
