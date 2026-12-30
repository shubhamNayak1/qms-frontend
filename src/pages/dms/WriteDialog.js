import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { getWrittenApi, saveWrittenApi } from '../../api/dmsApi';
import SectionsEditor, { fromSections, sectionsProblem, toSections } from './SectionsEditor';
import PdfPreview from './PdfPreview';

/** Changes the text of a draft that was written in the app. */
const WriteDialog = ({ doc, onClose, onSaved }) => {
  const [sections, setSections] = useState(null);
  const [touched, setTouched] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const id = doc?.id;
  useEffect(() => {
    if (!id) return;
    setSections(null); setError(null); setTouched(false);
    getWrittenApi(id).then(({ data }) => { setSections(toSections(data.data.sections)); setRevision(data.data.revision); })
      .catch((err) => setError(err.response?.data?.message || 'The text could not be loaded.'));
  }, [id]);
  if (!doc) return null;
  const close = () => { if (!busy && (!touched || window.confirm('Close without saving what you wrote?'))) onClose(); };
  const checked = (go) => () => { const problem = sectionsProblem(sections); setError(problem); if (!problem) go(); };
  const save = async () => {
    setBusy(true);
    try { await saveWrittenApi(doc, { basedOn: revision, sections: fromSections(sections) }); onSaved(); onClose(); }
    catch (err) { setError(err.response?.data?.message || 'The text was not saved.'); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={close} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Edit text
        <Typography variant="caption" color="text.secondary" component="div">{doc.docNumber} · v{doc.version} · {doc.title}</Typography>
      </DialogTitle>
      <DialogContent dividers sx={{ minHeight: 420 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {sections ? <SectionsEditor sections={sections} onChange={(v, byHand = true) => { if (byHand) setTouched(true); setSections(v); }} /> : !error && <Box sx={{ textAlign: 'center', py: 8 }}><CircularProgress /></Box>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={busy}>Cancel</Button>
        <Button variant="outlined" disabled={busy || !sections} onClick={checked(() => setPreview({ documentId: id, sections: fromSections(sections) }))}>Preview PDF</Button>
        <Button variant="contained" disabled={busy || !sections || !touched} onClick={checked(save)}>{busy ? 'Saving…' : 'Save text'}</Button>
      </DialogActions>
      <PdfPreview request={preview} onClose={() => setPreview(null)} />
    </Dialog>
  );
};

export default WriteDialog;
