import React, { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { cancelEnrollmentApi, revokeCertificateApi, waiveEnrollmentApi } from '../../api/lmsApi';

const KINDS = {
  cancel: { title: 'Cancel training', button: 'Cancel training', back: 'Keep it',
            text: 'The person no longer has to do this training. Use it for a course given to the wrong person. It does not count as trained and can be assigned again.',
            call: (id, reason) => cancelEnrollmentApi(id, reason) },
  waive:  { title: 'Excuse from training', button: 'Excuse', back: 'Back',
            text: 'The person does not need this training, for example because the knowledge is proven another way. It counts as fulfilled.',
            call: (id, reason) => waiveEnrollmentApi(id, { reason }) },
  revoke: { title: 'Take certificate back', button: 'Take back', back: 'Back',
            text: 'The certificate is no longer valid. If the course still runs, the person gets it again.',
            call: (id, reason) => revokeCertificateApi(id, reason) },
};

/** Cancel or excuse a training, or take a certificate back. Always with a reason. */
const TrainingDecisionDialog = ({ kind, row, onClose, onDone }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setReason(''); setError(null); }, [kind, row?.id]);
  if (!kind || !row) return null;
  const k = KINDS[kind];

  const save = async () => {
    setBusy(true); setError(null);
    try { await k.call(row.id, reason.trim()); onDone(); onClose(); }
    catch (e) { setError(e.response?.data?.message || e.message); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {k.title}
        <Typography variant="body2" color="text.secondary">{row.userName} · {row.programTitle}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" sx={{ mb: 2 }}>{k.text}</Typography>
        <TextField label="Reason" required autoFocus fullWidth multiline minRows={2} value={reason}
                   inputProps={{ maxLength: 500 }} onChange={(e) => setReason(e.target.value)} />
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{k.back}</Button>
        <Button variant="contained" onClick={save} disabled={busy || !reason.trim()}>{k.button}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default TrainingDecisionDialog;
