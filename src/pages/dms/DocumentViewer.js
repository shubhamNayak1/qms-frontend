import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, IconButton, Typography } from '@mui/material';
import { Close as CloseIcon, Print as PrintIcon } from '@mui/icons-material';
import { downloadDocumentApi } from '../../api/dmsApi';
import { blobErrorMessage } from '../../utils/helpers';

/** Shows a PDF on screen. `onClose` gets the id of the reading to confirm, or null. */
const DocumentViewer = ({ doc, canPrint, onClose }) => {
  const [printing, setPrinting] = useState(false);
  const [url, setUrl] = useState(null);
  const [logId, setLogId] = useState(null);
  const [error, setError] = useState(null);
  const id = doc?.id;
  useEffect(() => {
    if (!id) return undefined;
    let made = null, gone = false;
    setUrl(null); setLogId(null); setError(null);
    downloadDocumentApi(id, 'VIEW').then((res) => {
      if (gone) return;
      made = URL.createObjectURL(res.data);
      setUrl(made); setLogId(res.headers?.['x-download-log-id'] || null);
    }).catch(async (err) => { const text = await blobErrorMessage(err, 'The document could not be opened.'); if (!gone) setError(text); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  if (!doc) return null;
  const close = () => onClose(logId);
  // Fetched again for printing, so that the print is recorded.
  const print = async () => {
    setPrinting(true); setError(null);
    try {
      const res = await downloadDocumentApi(id, 'PRINT');
      const src = URL.createObjectURL(res.data);
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
      frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
      frame.src = src;
      document.body.appendChild(frame);
      setTimeout(() => { frame.remove(); URL.revokeObjectURL(src); }, 300000);
    } catch (err) {
      setError(await blobErrorMessage(err, 'The document could not be printed.'));
    } finally { setPrinting(false); }
  };
  return (
    <Dialog open fullScreen onClose={close}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography fontWeight={700} noWrap sx={{ flex: 1 }}>{doc.docNumber} v{doc.version} · {doc.title}</Typography>
        {canPrint && <Button size="small" startIcon={<PrintIcon />} onClick={print} disabled={!url || printing}>Print uncontrolled copy</Button>}
        <IconButton onClick={close} aria-label="Close"><CloseIcon /></IconButton>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.200' }}>
        {error ? <Alert severity="error">{error}</Alert> : !url ? <CircularProgress />
          : <iframe title={doc.title} src={`${url}#toolbar=0`} style={{ border: 0, width: '100%', height: '100%' }} />}
      </Box>
    </Dialog>
  );
};

export default DocumentViewer;
