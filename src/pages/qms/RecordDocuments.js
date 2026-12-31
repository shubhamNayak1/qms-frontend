import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, TextField, Typography } from '@mui/material';
import { addRecordDocumentApi, endRecordDocumentApi, getRecordDocumentsApi } from '../../api/recordDocumentsApi';
import { DocumentPicker } from '../dms/ChangeViews';
import { useAuth } from '../../store/AuthContext';

const TYPES = { capa: 'CAPA', deviation: 'DEVIATION', incident: 'INCIDENT', changeControl: 'CHANGE_CONTROL', marketComplaint: 'MARKET_COMPLAINT' };

/** Controlled documents that belong to this record, such as the SOP that was not followed or the one a CAPA changes. */
const RecordDocuments = ({ moduleKey, recordId }) => {
  const { hasProduct } = useAuth();
  const type = hasProduct('DMS') ? TYPES[moduleKey] : null;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [ending, setEnding] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { if (type) getRecordDocumentsApi(type, recordId).then(({ data: d }) => setData(d.data)).catch(() => setData(null)); }, [type, recordId]);
  useEffect(() => { setAdding(false); setEnding(null); setError(null); load(); }, [load]);
  const run = async (call) => {
    setBusy(true); setError(null);
    try { const { data: d } = await call(); setData(d.data); setAdding(false); setChosen(null); setEnding(null); }
    catch (err) { setError(err.response?.data?.message || 'This was not saved.'); } finally { setBusy(false); }
  };
  if (!data || (!data.documents.length && !data.mayEdit)) return null;
  return (
    <Paper variant="outlined" sx={{ p: 1.5, mb: 1.5, borderRadius: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="body2" fontWeight={700}>Documents ({data.documents.length})</Typography>
        {data.mayEdit && !adding && <Button size="small" onClick={() => { setAdding(true); setError(null); }}>Add document</Button>}
      </Box>
      {error && <Alert severity="error" sx={{ my: 1 }}>{error}</Alert>}
      {adding && (
        <Box sx={{ display: 'flex', gap: 1, my: 1, alignItems: 'center' }}>
          <DocumentPicker label="Document" value={chosen} onChange={setChosen} />
          <Button size="small" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
          <Button size="small" variant="contained" disabled={busy || !chosen} onClick={() => run(() => addRecordDocumentApi(type, recordId, chosen.id))}>Add</Button>
        </Box>
      )}
      {!data.documents.length && !adding && <Typography variant="body2" color="text.secondary">No documents on this record.</Typography>}
      {data.documents.map((d) => (
        <Box key={d.id} sx={{ py: 1, borderTop: '1px solid', borderColor: 'divider', mt: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap>{d.title}</Typography>
              <Typography variant="caption" color="text.secondary">
                {d.docNumber} · v{d.version}{d.currentVersion && d.currentVersion !== d.version ? `, now v${d.currentVersion}` : ''} · added by {d.addedByName}
              </Typography>
            </Box>
            {d.currentId && <Button size="small" href={`/dms?doc=${d.currentId}`} target="_blank" rel="noopener noreferrer">Open</Button>}
            {data.mayEdit && <Button size="small" color="error" onClick={() => { setEnding(d.id); setReason(''); }}>Take off</Button>}
          </Box>
          {ending === d.id && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <TextField size="small" fullWidth required autoFocus label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} inputProps={{ maxLength: 400 }} />
              <Button size="small" onClick={() => setEnding(null)} disabled={busy}>Cancel</Button>
              <Button size="small" variant="contained" color="error" sx={{ whiteSpace: 'nowrap' }} disabled={busy || !reason.trim()} onClick={() => run(() => endRecordDocumentApi(d.id, reason.trim()))}>Take off</Button>
            </Box>
          )}
        </Box>
      ))}
    </Paper>
  );
};

export default RecordDocuments;
