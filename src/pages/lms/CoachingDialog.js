import React, { useEffect, useState } from 'react';
import { TextField, Typography } from '@mui/material';
import { recordCoachingApi } from '../../api/lmsApi';
import { FormDialog } from './planUi';

/** The one-to-one session that comes before a repeated exam. */
const CoachingDialog = ({ row, onClose, onDone }) => {
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); }, [row]);
  return (
    <FormDialog open={!!row} title="One-to-one session" onClose={onClose} onSave={async () => { await recordCoachingApi(row.id, note); onClose(); onDone(); }}>
      <Typography variant="body2">{row?.userName} did not pass the exam of {row?.programTitle}. After this session the exam can be taken again.</Typography>
      <TextField size="small" label="What was talked through *" multiline minRows={3} value={note} onChange={(e) => setNote(e.target.value)} />
    </FormDialog>
  );
};

export default CoachingDialog;
