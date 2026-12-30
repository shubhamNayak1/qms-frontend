import React, { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { acknowledgeDocumentApi } from '../../api/dmsApi';

/**
 * Asks the reader of a controlled document to confirm it. `reading` is
 * { logId, ref, title } of the download to confirm, or null when closed.
 * "Later" leaves it open: the document keeps showing it as not confirmed.
 */
const ReadConfirmDialog = ({ reading, onClose, onConfirmed }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(null);   // keeps the text while the dialog fades out
  useEffect(() => { if (reading) { setShown(reading); setError(null); } }, [reading]);

  const confirm = async () => {
    setBusy(true); setError(null);
    try {
      await acknowledgeDocumentApi(reading.logId, reading.ref);
      onConfirmed?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Your confirmation was not saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!reading} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Confirm reading</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" fontWeight={700}>{shown?.title}</Typography>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>{shown?.ref}</Typography>
        <Typography variant="body2">
          This is a controlled document. Read it, then confirm with your password.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Later</Button>
        <Button variant="contained" onClick={confirm} disabled={busy}>I have read and understood it</Button>
      </DialogActions>
    </Dialog>
  );
};

export default ReadConfirmDialog;
