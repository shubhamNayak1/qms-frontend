import React, { useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { EmptyState, Panel, TableSkeleton } from '../../components/ui';
import { getPlanPeopleApi, getTrainersApi, saveTrainerApi } from '../../api/lmsApi';
import { FormDialog, personLabel, Pick, programLabel, useList, usePrograms } from './planUi';

const TrainerForm = ({ row, onClose, onSaved }) => {
  const people = useList(getPlanPeopleApi);
  const programs = usePrograms();
  const options = [...(programs.rows || []), ...(row?.programs || []).filter((t) => !(programs.rows || []).some((p) => p.id === t.id))];
  const [form, setForm] = useState({ userId: row?.userId ?? null, name: row?.name || '', organisation: row?.organisation || '', qualification: row?.qualification || '',
    active: row?.active ?? true, programIds: (row?.programs || []).map((p) => p.id) });
  const [outside, setOutside] = useState(!!row && !row.userId);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <FormDialog open title={row ? `Edit ${row.name}` : 'New qualified trainer'} onClose={onClose}
      onSave={async () => { await saveTrainerApi(row?.id, { ...form, userId: outside ? null : form.userId, name: outside ? form.name : null }); onSaved(); }}>
      <FormControlLabel control={<Switch checked={outside} onChange={(e) => setOutside(e.target.checked)} />} label="Trainer from outside the company" />
      {outside ? (<>
        <TextField size="small" label="Name *" value={form.name} onChange={(e) => set('name', e.target.value)} />
        <TextField size="small" label="Company" value={form.organisation} onChange={(e) => set('organisation', e.target.value)} />
      </>) : <Pick label="Person *" options={people.rows} value={form.userId} onChange={(v) => set('userId', v)} getLabel={personLabel} />}
      <TextField size="small" label="Why this person is qualified *" multiline minRows={2} value={form.qualification} onChange={(e) => set('qualification', e.target.value)} helperText="Education, experience or train-the-trainer course" />
      <Pick multiple label="May give these trainings *" options={options} value={form.programIds} onChange={(v) => set('programIds', v)} getLabel={programLabel} />
      {row && <FormControlLabel control={<Switch checked={form.active} onChange={(e) => set('active', e.target.checked)} />} label={form.active ? 'Active' : 'Disabled: cannot be chosen for new sessions'} />}
    </FormDialog>
  );
};

const TrainersPanel = () => {
  const { rows, error, reload } = useList(() => getTrainersApi());
  const [form, setForm] = useState(null);
  return (
    <Panel title="Qualified trainers" subtitle="Once a training has a qualified trainer, its sessions can only be given by somebody from this list."
      action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setForm({})}>Add trainer</Button>}>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows === null ? <TableSkeleton rows={4} cols={4} /> : rows.length === 0 ? <EmptyState title="No qualified trainers yet" text="Until then, any trainer name can be typed on a session." /> : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>{['Trainer', 'Qualification', 'May give', 'Status', ''].map((h, i) => <TableCell key={i}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} sx={{ opacity: r.active ? 1 : 0.6 }}>
                  <TableCell>{r.name}{r.organisation && ` (${r.organisation})`}</TableCell>
                  <TableCell sx={{ maxWidth: 320, whiteSpace: 'pre-wrap' }}>{r.qualification}</TableCell>
                  <TableCell>{r.programs.map((p) => p.code).join(', ')}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={r.active ? 'success' : 'default'} label={r.active ? 'Active' : 'Disabled'} /></TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => setForm({ row: r })}>Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {form && <TrainerForm row={form.row} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </Panel>
  );
};

export default TrainersPanel;
