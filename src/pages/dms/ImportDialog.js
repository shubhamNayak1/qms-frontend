import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { checkImportApi, getImportListApi, runImportApi, saveDocumentDownload } from '../../api/dmsApi';
import { blobErrorMessage } from '../../utils/helpers';

const MAX_MB = 50;   // for one request, as on the server

/** Many documents at once: an Excel list and the files it names. Nothing is stored before the check. */
const ImportDialog = ({ open, onClose, onDone }) => {
  const [list, setList] = useState(null);
  const [files, setFiles] = useState([]);
  const [duplicates, setDuplicates] = useState(false);
  const [result, setResult] = useState(null);
  const [stored, setStored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setList(null); setFiles([]); setDuplicates(false); setResult(null); setStored(false); setError(null); } }, [open]);

  const work = async (call) => {
    setBusy(true); setError(null);
    try { await call(); } catch (err) { setError(await blobErrorMessage(err, 'This did not work. Try again.')); } finally { setBusy(false); }
  };
  const size = files.reduce((n, f) => n + f.size, list?.size || 0) / 1048576;
  const check = () => work(async () => { const { data } = await checkImportApi(list, files.map((f) => f.name)); setResult(data.data); });
  const run = () => work(async () => {
    const { data } = await runImportApi(list, files, duplicates);
    setResult(data.data); setStored(true);
    if (data.data.good) onDone?.(data.data.good === 1 ? '1 document added as a draft.' : `${data.data.good} documents added as drafts.`);
  });
  const pick = (label, multiple, accept, onPick) => (
    <Button variant="outlined" component="label" disabled={busy || stored}>
      {label}
      <input hidden type="file" multiple={multiple} accept={accept} onChange={(e) => { onPick([...e.target.files]); setResult(null); e.target.value = ''; }} />
    </Button>
  );

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Import documents</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!stored && (
          <>
            <Box>
              <Typography variant="body2" sx={{ mb: 1 }}>Fill in the Excel list, one row for each document. Then add the list and the files it names. A Word or Excel file can come with its PDF.</Typography>
              <Button size="small" onClick={() => work(async () => saveDocumentDownload(await getImportListApi(), 'Document list.xlsx'))} disabled={busy}>Download the empty list</Button>
            </Box>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
              {pick(list ? 'Change list' : 'Choose list', false, '.xlsx,.xls', ([f]) => f && setList(f))}
              <Typography variant="body2" color="text.secondary">{list?.name || 'No list yet'}</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
              {pick(files.length ? 'Change files' : 'Choose files', true, undefined, setFiles)}
              <Typography variant="body2" color="text.secondary">{files.length ? `${files.length} file${files.length === 1 ? '' : 's'}, ${size.toFixed(1)} MB` : 'No files yet'}</Typography>
            </Box>
            {size > MAX_MB && <Alert severity="warning">One import can have up to {MAX_MB} MB. Split the list and the files.</Alert>}
          </>
        )}
        {result && (
          <>
            <Alert severity={result.bad ? 'warning' : 'success'}>
              {stored ? `${result.good} added as drafts` : `${result.good} ready to import`}{result.bad ? `, ${result.bad} with a problem. ${stored ? 'Correct these rows and import them in a new list.' : 'Rows with a problem are left out.'}` : '.'}
              {result.unusedFiles?.length > 0 && ` Not named in the list: ${result.unusedFiles.join(', ')}.`}
            </Alert>
            <TableContainer sx={{ maxHeight: 340 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow>{['Row', 'Title', 'File', stored ? 'Number' : 'Result'].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {result.rows.map((r) => (
                    <TableRow key={r.line}>
                      <TableCell>{r.line}</TableCell>
                      <TableCell>{r.title || '—'}</TableCell>
                      <TableCell sx={{ wordBreak: 'break-word' }}>{r.fileName || '—'}</TableCell>
                      <TableCell sx={{ color: r.problem ? 'error.main' : 'success.dark' }}>{r.problem || r.docNumber || 'Ready'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            {!stored && (
              <FormControlLabel control={<Checkbox size="small" checked={duplicates} onChange={(e) => setDuplicates(e.target.checked)} />}
                                label={<Typography variant="body2">Also import when another document has the same title or file</Typography>} />
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>{stored ? 'Close' : 'Cancel'}</Button>
        {!stored && (result?.good
          ? <Button variant="contained" onClick={run} disabled={busy}>{busy ? 'Importing…' : `Import ${result.good}`}</Button>
          : <Button variant="contained" onClick={check} disabled={busy || !list || size > MAX_MB}>{busy ? 'Checking…' : 'Check'}</Button>)}
      </DialogActions>
    </Dialog>
  );
};

export default ImportDialog;
