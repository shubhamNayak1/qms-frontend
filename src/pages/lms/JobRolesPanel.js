import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Grid, IconButton, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { Add as AddIcon, PictureAsPdf as PdfIcon } from '@mui/icons-material';
import { EmptyState, Panel, TableSkeleton, UI } from '../../components/ui';
import { assignJobRoleApi, downloadTrainingRecordApi, getJobRoleApi, getJobRolesApi, getPlanPeopleApi, saveJobRoleApi } from '../../api/lmsApi';
import { downloadBlob } from '../../api/qmsReportsApi';
import { formatDate } from '../../utils/helpers';
import { FormDialog, messageOf, personLabel, Pick, programLabel, useList, usePrograms } from './planUi';

const STATE = {
  DONE: ['Done', 'success'], OPEN: ['Open', 'info'], LATE: ['Overdue', 'error'], MISSING: ['Not assigned', 'warning'],
};

const RoleForm = ({ role, onClose, onSaved }) => {
  const programs = usePrograms();
  const people = useList(getPlanPeopleApi);
  const [form, setForm] = useState({ title: '', jobDescription: '', responsibilities: '', active: true, people: [], training: [], ...role });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  // A training that ended later still belongs to the role until somebody takes it off.
  const options = [...(programs.rows || []), ...(role?.training || []).map((t) => ({ id: t.programId, code: t.code, title: t.title }))
    .filter((t) => !(programs.rows || []).some((p) => p.id === t.id))];
  const days = Object.fromEntries(form.training.map((t) => [t.programId, t.dueWithinDays]));
  return (
    <FormDialog open title={role ? `Edit ${role.title}` : 'New job role'} maxWidth="md" onClose={onClose}
      onSave={async () => { const { data } = await saveJobRoleApi(role?.id, form); onSaved(data.data.id); }}>
      <TextField size="small" label="Job role *" value={form.title} onChange={(e) => set('title', e.target.value)} />
      <TextField size="small" label="Job description" multiline minRows={3} value={form.jobDescription || ''} onChange={(e) => set('jobDescription', e.target.value)} />
      <TextField size="small" label="Responsibilities" multiline minRows={3} value={form.responsibilities || ''} onChange={(e) => set('responsibilities', e.target.value)} />
      <Pick multiple label="People in this job role" options={people.rows} value={form.people} onChange={(v) => set('people', v)} getLabel={personLabel}
        helperText="A person has one job role. Choosing someone here moves them from their earlier role." />
      <Pick multiple label="Training this role needs" options={options} value={form.training.map((t) => t.programId)} getLabel={programLabel}
        onChange={(v) => set('training', v.map((id) => ({ programId: id, dueWithinDays: days[id] ?? 30 })))} />
      {form.training.map((t) => (
        <Box key={t.programId} sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography variant="body2" sx={{ flex: 1 }}>{programLabel(options.find((p) => p.id === t.programId) || { code: '…', title: '' })}</Typography>
          <TextField size="small" type="number" label="Days to finish" sx={{ width: 140 }} value={t.dueWithinDays} inputProps={{ min: 1 }}
            onChange={(e) => set('training', form.training.map((x) => (x.programId === t.programId ? { ...x, dueWithinDays: e.target.value === '' ? '' : Number(e.target.value) } : x)))} />
        </Box>
      ))}
      {role && <FormControlLabel control={<Switch checked={form.active} onChange={(e) => set('active', e.target.checked)} />} label={form.active ? 'In use' : 'Not in use: no training is assigned for this role'} />}
    </FormDialog>
  );
};

/** Job roles, who holds them, and who still lacks a training the role needs. */
const JobRolesPanel = () => {
  const { rows, error, reload } = useList(getJobRolesApi);
  const [openId, setOpenId] = useState(null);
  const [role, setRole] = useState(null);
  const [form, setForm] = useState(null);   // { role? }
  const [note, setNote] = useState(null);   // { ok, text }

  const loadRole = (id) => getJobRoleApi(id).then(({ data }) => setRole(data.data)).catch((e) => setNote({ text: messageOf(e, 'The job role could not be loaded.') }));
  useEffect(() => { setRole(null); if (openId) loadRole(openId); }, [openId]);

  const assign = async () => {
    try {
      const { data } = await assignJobRoleApi(role.id);
      const n = data.data.assigned;
      setNote({ ok: true, text: n ? `${n} training${n === 1 ? '' : 's'} assigned.` : 'Nothing was missing, or the training is not running yet.' });
      reload(); loadRole(role.id);
    } catch (e) { if (!e.esignCancelled) setNote({ text: messageOf(e, 'The training was not assigned.') }); }
  };
  const record = (u) => downloadTrainingRecordApi(u.id).then((res) => downloadBlob(res, `Training record ${u.name}.pdf`)).catch(() => setNote({ text: 'The training record could not be made.' }));
  const cell = (u, t) => role.matrix.find((m) => m.userId === u.id && m.programId === t.programId);
  const missing = role?.matrix.some((m) => m.state === 'MISSING');

  return (
    <>
      {(error || note) && <Alert severity={note?.ok ? 'success' : 'error'} sx={{ mb: 2 }} onClose={note ? () => setNote(null) : undefined}>{note?.text || error}</Alert>}
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={4}>
          <Panel title="Job roles" action={<Button size="small" startIcon={<AddIcon />} onClick={() => setForm({})}>New job role</Button>}>
            {rows === null ? <TableSkeleton rows={4} cols={2} /> : rows.length === 0
              ? <EmptyState title="No job roles yet" text="A job role says what a person does and which training it needs." />
              : rows.map((r) => (
                <Box key={r.id} component="button" type="button" onClick={() => setOpenId(r.id)}
                  sx={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', border: 0, borderRadius: 2, p: 1.25, cursor: 'pointer',
                        bgcolor: openId === r.id ? '#EFF5FF' : 'transparent', opacity: r.active ? 1 : 0.6, '&:hover': { bgcolor: openId === r.id ? '#EFF5FF' : UI.subtle } }}>
                  <Typography variant="body2" fontWeight={700}>{r.title}{!r.active && ' (not in use)'}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {r.people} {r.people === 1 ? 'person' : 'people'} · {r.trainings} training{r.trainings === 1 ? '' : 's'}
                    {r.gaps > 0 && <Box component="span" sx={{ color: UI.critical, fontWeight: 700 }}> · {r.gaps} missing or overdue</Box>}
                  </Typography>
                </Box>
              ))}
          </Panel>
        </Grid>
        <Grid item xs={12} md={8}>
          {!role ? (
            <Panel title="Job role"><EmptyState title="Choose a job role" text="You see its description, its people and what training is missing." /></Panel>
          ) : (
            <Panel title={role.title} subtitle={role.changedAt ? `Description last changed ${formatDate(role.changedAt)}` : undefined}
              action={<Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" onClick={() => setForm({ role: { ...role, people: role.people.map((p) => p.id) } })}>Edit</Button>
                {missing && role.active && <Button size="small" variant="contained" onClick={assign}>Assign missing training</Button>}
              </Box>}>
              {[['Job description', role.jobDescription], ['Responsibilities', role.responsibilities]].filter(([, v]) => v).map(([k, v]) => (
                <Box key={k} sx={{ mb: 1.5 }}>
                  <Typography variant="overline" color="text.secondary">{k}</Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{v}</Typography>
                </Box>
              ))}
              {role.people.length === 0 ? <EmptyState title="Nobody has this job role" text="Use Edit to add people." /> : (
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead><TableRow>
                      <TableCell>Person</TableCell>
                      {role.training.map((t) => <TableCell key={t.programId}><Tooltip title={`${t.title} · within ${t.dueWithinDays} days`}><span>{t.code}</span></Tooltip></TableCell>)}
                      <TableCell />
                    </TableRow></TableHead>
                    <TableBody>
                      {role.people.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell>{u.name}<Typography variant="caption" color="text.secondary" component="div">{u.department}</Typography></TableCell>
                          {role.training.map((t) => {
                            const c = cell(u, t);
                            const [label, color] = STATE[c?.state] || STATE.MISSING;
                            return <TableCell key={t.programId}><Chip size="small" label={label} color={color} variant="outlined" />
                              <Typography variant="caption" color="text.secondary" component="div">{c?.state === 'DONE' ? formatDate(c.completedAt) : c?.dueDate && c.state !== 'MISSING' ? `due ${formatDate(c.dueDate)}` : ''}</Typography></TableCell>;
                          })}
                          <TableCell align="right"><Tooltip title="Training record (PDF)"><IconButton size="small" aria-label={`Training record of ${u.name}`} onClick={() => record(u)}><PdfIcon fontSize="small" /></IconButton></Tooltip></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
              {role.training.length === 0 && role.people.length > 0 && <Typography variant="caption" color="text.secondary">No training is set for this role yet.</Typography>}
            </Panel>
          )}
        </Grid>
      </Grid>
      {form && <RoleForm role={form.role} onClose={() => setForm(null)} onSaved={(id) => { setForm(null); reload(); if (openId === id) loadRole(id); else setOpenId(id); }} />}
    </>
  );
};

export default JobRolesPanel;
