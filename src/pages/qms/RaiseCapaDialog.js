import React, { useEffect, useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography,
} from '@mui/material';
import { raiseCapaFromApi } from '../../api/qmsApi';

/** Makes a draft CAPA from a deviation, incident, change control or complaint. */
const RaiseCapaDialog = ({ open, moduleKey, record, onClose, onRaised }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setReason(''); setError(null); } }, [open]);

  const raise = async () => {
    setBusy(true); setError(null);
    try {
      await raiseCapaFromApi(moduleKey, record.id, reason.trim());
      onClose();
      onRaised();
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        Raise CAPA
        <Typography variant="body2" color="text.secondary">{record?.recordNumber} · {record?.title}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" sx={{ mb: 2 }}>
          This makes a draft CAPA linked to this record. {record?.raisedByName
            ? <><strong>{record.raisedByName}</strong> gets it to fill in and submit.</>
            : 'The person who raised this record gets it to fill in and submit.'}
        </Typography>
        <TextField label="Reason / preliminary investigation" value={reason} autoFocus fullWidth multiline minRows={3}
                   onChange={(e) => setReason(e.target.value)}
                   helperText="Left empty, the description of this record is copied." />
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={raise} disabled={busy}>{busy ? 'Raising…' : 'Raise CAPA'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default RaiseCapaDialog;
