import React, { useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { EmptyState, Panel, TableSkeleton } from '../../components/ui';
import { getClassroomsApi, saveClassroomApi } from '../../api/lmsApi';
import { FormDialog, useList } from './planUi';

const RoomForm = ({ row, onClose, onSaved }) => {
  const [form, setForm] = useState({ code: '', name: '', location: '', capacity: 20, equipment: '', isActive: true, ...row });
  const field = (k, label, more = {}) => <TextField size="small" label={label} value={form[k] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} {...more} />;
  return (
    <FormDialog open title={row ? `Edit ${row.name}` : 'New classroom'} onClose={onClose}
      onSave={async () => {
        await saveClassroomApi(row?.id, { code: form.code, name: form.name, location: form.location, capacity: Number(form.capacity) || null, equipment: form.equipment, description: form.description, isActive: form.isActive });
        onSaved();
      }}>
      {field('code', 'Code *')}
      {field('name', 'Name *')}
      {field('location', 'Where it is')}
      {field('capacity', 'Seats *', { type: 'number', inputProps: { min: 1, max: 1000 } })}
      {field('equipment', 'Equipment')}
      {row && <FormControlLabel control={<Switch checked={!!form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />} label={form.isActive ? 'In use' : 'Disabled: cannot be booked'} />}
    </FormDialog>
  );
};

const ClassroomsPanel = () => {
  const { rows, error, reload } = useList(() => getClassroomsApi(false));
  const [form, setForm] = useState(null);
  return (
    <Panel title="Classrooms" action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setForm({})}>Add classroom</Button>}>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows === null ? <TableSkeleton rows={4} cols={4} /> : rows.length === 0 ? <EmptyState title="No classrooms yet" text="Add the rooms where training is held; they can then be chosen for a session." /> : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>{['Code', 'Name', 'Where', 'Seats', 'Equipment', 'Status', ''].map((h, i) => <TableCell key={i}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} sx={{ opacity: r.isActive ? 1 : 0.6 }}>
                  <TableCell>{r.code}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.location || '—'}</TableCell><TableCell>{r.capacity}</TableCell><TableCell>{r.equipment || '—'}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={r.isActive ? 'success' : 'default'} label={r.isActive ? 'In use' : 'Disabled'} /></TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => setForm({ row: r })}>Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {form && <RoomForm row={form.row} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </Panel>
  );
};

export default ClassroomsPanel;
