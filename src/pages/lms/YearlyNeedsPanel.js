import React, { useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { EmptyState, Panel, TableSkeleton } from '../../components/ui';
import { addNeedsApi, decideNeedApi, getNeedsApi, getPlanPeopleApi } from '../../api/lmsApi';
import { useAuth } from '../../store/AuthContext';
import { FormDialog, messageOf, MONTHS, personLabel, Pick, programLabel, useList, usePrograms } from './planUi';

const STATUS = { PROPOSED: ['Waiting for approval', 'warning'], APPROVED: ['Approved', 'success'], DECLINED: ['Declined', 'default'] };
const TRAINED = { DONE: 'Trained', OPEN: 'Assigned', LATE: 'Overdue', MISSING: 'Not assigned' };

const NeedForm = ({ year, onClose, onSaved }) => {
  const people = useList(getPlanPeopleApi);
  const programs = usePrograms();
  const now = new Date();
  const [form, setForm] = useState({ userIds: [], programId: null, topic: '', reason: '', month: year === now.getFullYear() ? now.getMonth() + 1 : 1 });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <FormDialog open title={`Training need for ${year}`} saveLabel="Add" onClose={onClose} onSave={async () => { await addNeedsApi({ ...form, year }); onSaved(); }}>
      <Pick multiple label="For whom *" options={people.rows} value={form.userIds} onChange={(v) => set('userIds', v)} getLabel={personLabel} />
      <Pick label="Training" options={programs.rows} value={form.programId} onChange={(v) => set('programId', v)} getLabel={programLabel} helperText="Leave empty when there is no such training yet, and write the topic below." />
      {!form.programId && <TextField size="small" label="Topic *" value={form.topic} onChange={(e) => set('topic', e.target.value)} inputProps={{ maxLength: 300 }} />}
      <TextField size="small" select label="Planned month" value={form.month} onChange={(e) => set('month', e.target.value)}>
        {MONTHS.map((m, i) => <MenuItem key={m} value={i + 1}>{m}</MenuItem>)}
      </TextField>
      <TextField size="small" label="Why it is needed" multiline minRows={2} value={form.reason} onChange={(e) => set('reason', e.target.value)} />
    </FormDialog>
  );
};

/** What each person needs to learn in a year: asked for by the department head, approved by the training manager. */
const YearlyNeedsPanel = ({ canPlan }) => {
  const { user } = useAuth();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const { rows, error, reload } = useList(() => getNeedsApi(year), [year]);
  const [adding, setAdding] = useState(false);
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(null);

  const approve = async (r) => {
    setFailed(null);
    try { await decideNeedApi(r.id, true); reload(); }
    catch (e) { if (!e.esignCancelled) setFailed(messageOf(e, 'The need was not approved.')); }
  };
  return (
    <Panel title="Yearly training needs" subtitle={canPlan ? 'Approving assigns the training, due at the end of the planned month.' : 'You ask for your department; the training manager approves.'}
      action={<Box sx={{ display: 'flex', gap: 1.5 }}>
        <TextField size="small" select label="Year" value={year} onChange={(e) => setYear(e.target.value)} sx={{ width: 110 }}>
          {[thisYear - 1, thisYear, thisYear + 1].map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
        </TextField>
        <Button variant="contained" startIcon={<AddIcon />} disabled={year < thisYear} onClick={() => setAdding(true)}>Add need</Button>
      </Box>}>
      {(failed || error) && <Alert severity="error" sx={{ mb: 2 }}>{failed || error}</Alert>}
      {rows === null ? <TableSkeleton rows={5} cols={5} /> : rows.length === 0 ? <EmptyState title={`No training needs for ${year}`} text="Use “Add need” to plan training for a person." /> : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>{['Month', 'Person', 'Training or topic', 'Why', 'Asked by', 'Status', ''].map((h, i) => <TableCell key={i}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{MONTHS[r.month - 1]}</TableCell>
                  <TableCell>{r.userName}<Typography variant="caption" color="text.secondary" component="div">{r.department}</Typography></TableCell>
                  <TableCell>{r.topic}{r.programCode && <Typography variant="caption" color="text.secondary" component="div">{r.programCode}</Typography>}</TableCell>
                  <TableCell sx={{ maxWidth: 260 }}>{r.reason || '—'}</TableCell>
                  <TableCell>{r.proposedBy}</TableCell>
                  <TableCell>
                    <Chip size="small" label={STATUS[r.status][0]} color={STATUS[r.status][1]} variant="outlined" />
                    <Typography variant="caption" color="text.secondary" component="div">{r.status === 'DECLINED' ? r.decisionNote : r.state ? TRAINED[r.state] : ''}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canPlan && r.status === 'PROPOSED' && r.userId !== user?.id && (<>
                      <Button size="small" onClick={() => approve(r)}>Approve</Button>
                      <Button size="small" color="inherit" onClick={() => { setReason(''); setDeclining(r); }}>Decline</Button>
                    </>)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {adding && <NeedForm year={year} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      <FormDialog open={!!declining} title="Decline this need" saveLabel="Decline" onClose={() => setDeclining(null)}
        onSave={async () => { await decideNeedApi(declining.id, false, reason); setDeclining(null); reload(); }}>
        <Typography variant="body2">{declining?.userName}: {declining?.topic}</Typography>
        <TextField size="small" label="Reason *" multiline minRows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormDialog>
    </Panel>
  );
};

export default YearlyNeedsPanel;
