import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, FormControlLabel, MenuItem, Radio, RadioGroup, TextField, Typography } from '@mui/material';
import { recordPracticalCheckApi } from '../../api/lmsApi';
import { EmptyState } from '../../components/ui';
import { formatDate } from '../../utils/helpers';
import { FormDialog } from './planUi';

const KIND = { PRACTICAL: 'Practical check', HR: 'HR review', QA: 'QA approval' };
const today = () => new Date().toLocaleDateString('en-CA');

/** The checker saw the work: each task, the day and the result. */
const PracticalDialog = ({ row, onClose, onDone }) => {
  const [form, setForm] = useState({});
  useEffect(() => { setForm({ checkedOn: today(), shown: (row?.tasks || []).map(() => null), passed: '', remark: '' }); }, [row]);
  const shown = form.shown || [];
  const save = async () => {
    await recordPracticalCheckApi(row.enrollmentId, { checkedOn: form.checkedOn || null, shown, passed: form.passed === '' ? null : form.passed === 'YES', remark: form.remark }, row);
    onClose(); onDone();
  };
  return (
    <FormDialog open={!!row} title="Practical check" maxWidth="md" onClose={onClose} onSave={save} saveLabel="Save check">
      <Typography variant="body2"><b>{row?.userName}</b> · {row?.programCode} {row?.programTitle}</Typography>
      {(row?.checks || []).map((c, i) => (
        <Alert key={i} severity="info">Checked on {formatDate(c.checkedOn)} by {c.checkedBy}: more practice needed. {c.remark}</Alert>
      ))}
      {(row?.tasks || []).map((task, i) => (
        <Box key={task} sx={{ display: 'flex', alignItems: { sm: 'center' }, gap: 1, flexDirection: { xs: 'column', sm: 'row' }, borderBottom: '1px solid', borderColor: 'divider', pb: 1 }}>
          <Typography variant="body2" sx={{ flex: 1 }}>{task}</Typography>
          <RadioGroup row aria-label={task} value={shown[i] == null ? '' : shown[i] ? 'YES' : 'NO'}
                      onChange={(e) => setForm((f) => ({ ...f, shown: f.shown.map((x, j) => (j === i ? e.target.value === 'YES' : x)) }))}>
            <FormControlLabel value="YES" control={<Radio size="small" />} label="Shown correctly" />
            <FormControlLabel value="NO" control={<Radio size="small" />} label="Not yet" />
          </RadioGroup>
        </Box>
      ))}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1.5fr' } }}>
        <TextField size="small" type="date" label="Seen on *" InputLabelProps={{ shrink: true }} inputProps={{ max: today() }} value={form.checkedOn || ''} onChange={(e) => setForm((f) => ({ ...f, checkedOn: e.target.value }))} />
        <TextField size="small" select label="Result *" value={form.passed || ''} onChange={(e) => setForm((f) => ({ ...f, passed: e.target.value }))}>
          <MenuItem value="YES" disabled={shown.includes(false)}>Can do the work on their own</MenuItem>
          <MenuItem value="NO">More practice needed</MenuItem>
        </TextField>
      </Box>
      <TextField size="small" multiline minRows={2} label={form.passed === 'NO' ? 'What has to be practised *' : 'Remark'} value={form.remark || ''} onChange={(e) => setForm((f) => ({ ...f, remark: e.target.value }))} />
    </FormDialog>
  );
};

/** Trainings that wait for a check by this person. */
const ChecksView = ({ rows, onOpenReview, onChanged }) => {
  const [checking, setChecking] = useState(null);
  return (
    <Card sx={{ borderRadius: 3 }}>
      {(rows || []).length === 0 && <EmptyState title="Nothing waits for you" text="Practical checks, and inductions for HR and QA, appear here." />}
      {(rows || []).map((r) => (
        <Box key={r.enrollmentId} sx={{ display: 'grid', gap: 1.5, px: 2.5, py: 1.5, alignItems: 'center', borderBottom: '1px solid #F1F3F7',
                                        gridTemplateColumns: { xs: '1fr', md: '1fr 1.6fr 150px 130px 120px' } }}>
          <Box>
            <Typography variant="body2" fontWeight={600}>{r.userName}</Typography>
            <Typography variant="caption" color="text.secondary">{r.department || '—'}</Typography>
          </Box>
          <Box>
            <Typography variant="body2" fontWeight={600}>{r.programTitle}</Typography>
            <Typography variant="caption" color="text.secondary">{r.programCode}{r.lastScore != null && ` · exam ${Math.round(r.lastScore)}%`}</Typography>
          </Box>
          <Typography variant="body2">{KIND[r.kind]}</Typography>
          <Typography variant="body2" color="text.secondary">{r.dueDate ? `due ${formatDate(r.dueDate)}` : ''}</Typography>
          <Button size="small" variant="contained" onClick={() => (r.kind === 'PRACTICAL' ? setChecking(r) : onOpenReview(r.enrollmentId))}>{r.kind === 'PRACTICAL' ? 'Check' : 'Review'}</Button>
        </Box>
      ))}
      <PracticalDialog row={checking} onClose={() => setChecking(null)} onDone={onChanged} />
    </Card>
  );
};

export default ChecksView;
