import React, { useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Dialog, IconButton, Typography } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { previewWrittenApi } from '../../api/dmsApi';
import { blobErrorMessage } from '../../utils/helpers';

/** Shows how a text will look as PDF; nothing is saved. `request` is what the server needs, or null. */
const PdfPreview = ({ request, onClose }) => {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!request) return undefined;
    let made = null, gone = false;
    setUrl(null); setError(null);
    previewWrittenApi(request).then(({ data }) => { if (!gone) { made = URL.createObjectURL(data); setUrl(made); } })
      .catch(async (err) => { const text = await blobErrorMessage(err, 'The preview could not be made.'); if (!gone) setError(text); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [request]);
  return (
    <Dialog open={!!request} onClose={onClose} fullScreen>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography fontWeight={700} sx={{ flex: 1 }}>Preview. Nothing is saved yet.</Typography>
        <IconButton onClick={onClose} aria-label="Close preview"><CloseIcon /></IconButton>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.200' }}>
        {error ? <Alert severity="error">{error}</Alert> : !url ? <CircularProgress />
          : <iframe title="Preview" src={`${url}#toolbar=0`} style={{ border: 0, width: '100%', height: '100%' }} />}
      </Box>
    </Dialog>
  );
};

export default PdfPreview;
