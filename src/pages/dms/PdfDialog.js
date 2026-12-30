import React, { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { addPdfApi } from '../../api/dmsApi';
import FileDropZone, { fileProblem } from './FileDropZone';

/** The PDF of a draft that was uploaded as Word, Excel, PowerPoint or picture. */
const PdfDialog = ({ open, doc, onClose, onDone }) => {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setFile(null); setError(null); } }, [open]);
  if (!doc) return null;
  const source = doc.sourceFilename || doc.originalFilename;

  const save = async () => {
    const problem = fileProblem(file, true);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      await addPdfApi(doc, file);
      onClose();
      onDone('PDF saved.');
    } catch (err) { setError(err.response?.data?.message || 'The PDF was not saved.'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{doc.sourceFilename ? 'Replace PDF' : 'Add PDF'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Save {source} as PDF and add it here. People read and get the PDF. {source} stays with the document as its source file.
        </Typography>
        <FileDropZone pdfOnly file={file} onChange={setFile} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !file}>{busy ? 'Saving…' : 'Save PDF'}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default PdfDialog;
