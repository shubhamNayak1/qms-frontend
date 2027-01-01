import React, { useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import { recordDutyApi } from '../../api/qmsApi';
import { formatDate } from '../../utils/helpers';

const localDay = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** What is asked for when a duty is recorded; the server checks the same (RecordDuties). */
const FORMS = {
  CAPA: { button: 'No CAPA needed', title: 'No CAPA needed', note: 'Why is no CAPA needed?' },
  CUSTOMER: { button: 'Customer notified', title: 'Customer notified', date: 'Notified on', note: 'How, to whom, and reference', help: 'The app does not write to the customer itself.' },
  REGULATORY: { button: 'Authority notified', title: 'Authority notified', date: 'Notified on', note: 'How, to whom, and reference', help: 'The app does not write to the authority itself.' },
  AUTHORITY: { button: 'Reported', title: 'Complaint reported to the authority', date: 'Reported on', note: 'Reference of the report', max: 100 },
  TEMPORARY: { button: 'Record the end', title: 'End of the temporary change', date: 'Ended on', note: 'What was done and checked',
    outcomes: [['BACK', 'Back to the earlier state'], ['PERMANENT', 'Made permanent (name the new change control below)']] },
};

const DutyDialog = ({ duty, record, type, onClose, onDone }) => {
  const f = FORMS[duty.key];
  const [v, setV] = useState({ date: f.date ? localDay() : null, note: '', outcome: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  const ready = v.note.trim() && (!f.date || (v.date && v.date <= localDay())) && (!f.outcomes || v.outcome);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await recordDutyApi(type, record.id, duty.key, { date: v.date, note: v.note.trim(), outcome: v.outcome || null }, `${f.title}: ${record.recordNumber}`);
      onDone();
    } catch (e) {
      setError(e.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {f.title}
        <Typography variant="body2" color="text.secondary">{record.recordNumber} · {record.title}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {f.help && <Typography variant="body2" color="text.secondary">{f.help}</Typography>}
          {f.date && (
            <TextField label={f.date} type="date" value={v.date || ''} onChange={set('date')} required InputLabelProps={{ shrink: true }} inputProps={{ max: localDay() }}
                       error={!!v.date && v.date > localDay()} helperText={v.date > localDay() ? 'The date cannot be in the future.' : undefined} />
          )}
          {f.outcomes && (
            <RadioGroup value={v.outcome} onChange={set('outcome')}>
              {f.outcomes.map(([value, label]) => <FormControlLabel key={value} value={value} control={<Radio />} label={label} />)}
            </RadioGroup>
          )}
          <TextField label={f.note} value={v.note} onChange={set('note')} required multiline={!f.max} minRows={f.max ? undefined : 3} inputProps={{ maxLength: f.max || 4000 }} />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !ready}>{busy ? 'Saving…' : 'Save'}</Button>
      </DialogActions>
    </Dialog>
  );
};

/** What a record still asks for besides its workflow steps, and what was done of it. */
const RecordDuties = ({ record, type, onRaiseCapa, onChanged }) => {
  const [open, setOpen] = useState(null);
  const duties = record?.workflow?.duties || [];
  const done = record?.workflow?.dutiesDone || [];
  if (!duties.length && !done.length) return null;
  const today = localDay();
  const mayRaise = record.workflow.can?.includes('RAISE_CAPA');

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2, ...(duties.length && { borderColor: 'warning.main' }) }}>
      {duties.length > 0 && <Typography variant="subtitle2" fontWeight={700}>Still to do</Typography>}
      {duties.map((d) => (
        <Stack key={d.key} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ py: 0.75 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{d.text}</Typography>
            {d.beforeClosing && <Typography variant="caption" color="text.secondary">Needed before this record can be closed.</Typography>}
          </Box>
          {d.due && <Chip size="small" color={d.due < today ? 'error' : 'default'} label={`${d.due < today ? 'Late: was due' : 'By'} ${formatDate(d.due)}`} />}
          {d.key === 'CAPA' && mayRaise && <Button size="small" variant="contained" onClick={onRaiseCapa}>Raise CAPA</Button>}
          {d.mine && <Button size="small" variant="outlined" sx={{ whiteSpace: 'nowrap' }} onClick={() => setOpen(d)}>{FORMS[d.key].button}</Button>}
        </Stack>
      ))}
      {done.length > 0 && <Typography variant="subtitle2" fontWeight={700} sx={{ mt: duties.length ? 1 : 0 }}>Done</Typography>}
      {done.map((f) => (
        <Typography key={f.label} variant="body2" sx={{ wordBreak: 'break-word', whiteSpace: 'pre-line' }}>
          <Box component="span" sx={{ color: 'text.secondary' }}>{f.label}: </Box>{f.text}
        </Typography>
      ))}
      {open && <DutyDialog duty={open} record={record} type={type} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onChanged(); }} />}
    </Paper>
  );
};

export default RecordDuties;
