import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, MenuItem, TextField, Typography } from '@mui/material';
import { addRelationApi, endRelationApi, getChangesApi, getRelationsApi } from '../../api/dmsApi';
import { getRecordsOfDocumentApi } from '../../api/recordDocumentsApi';
import { getCoursesOfDocumentApi } from '../../api/lmsApi';
import { ROUTES } from '../../utils/constants';
import { StatusChip } from './DmsViews';
import { CHANGE_KINDS, ChangeChip, DocumentPicker } from './ChangeViews';

const RECORD_ROUTES = {
  CAPA: ROUTES.QMS_CAPA, DEVIATION: ROUTES.QMS_DEVIATION, INCIDENT: ROUTES.QMS_INCIDENT,
  MARKET_COMPLAINT: ROUTES.QMS_MARKET_COMPLAINT, CHANGE_CONTROL: ROUTES.QMS_CHANGE_CONTROL,
};

// [label from this document, label from the other side]
const KINDS = {
  PARENT:    ['Belongs under', 'Documents below this one'],
  FORM:      ['Uses the form', 'Form used by'],
  REFERENCE: ['Refers to', 'Referred to by'],
  TEMPORARY: ['Temporary instruction for', 'Has the temporary instruction'],
};

/** Related documents and the change requests of a document. */
const RelatedTab = ({ doc, onOpenDoc, onOpenChange }) => {
  const [data, setData] = useState(null);
  const [changes, setChanges] = useState([]);
  const [records, setRecords] = useState([]);   // of the other modules; empty without them
  const [courses, setCourses] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState('REFERENCE');
  const [other, setOther] = useState(null);
  const [ending, setEnding] = useState(null);
  const [reason, setReason] = useState('');
  const load = useCallback(() => getRelationsApi(doc.id).then((r) => setData(r.data?.data)).catch(() => setData({ relations: [] })), [doc.id]);
  useEffect(() => {
    load();
    getChangesApi({ docNumber: doc.docNumber }).then((r) => setChanges(r.data?.data || [])).catch(() => setChanges([]));
    getRecordsOfDocumentApi(doc.id).then((r) => setRecords(r.data?.data || [])).catch(() => setRecords([]));
    getCoursesOfDocumentApi(doc.id).then((r) => setCourses(r.data?.data || [])).catch(() => setCourses([]));
  }, [load, doc.docNumber, doc.id]);
  const run = async (work) => {
    setBusy(true); setError(null);
    try { await work(); setAdding(false); setOther(null); setEnding(null); await load(); }
    catch (err) { setError(err.response?.data?.message || 'This was not saved.'); } finally { setBusy(false); }
  };
  const relations = data?.relations || [];
  const groups = Object.entries(KINDS).flatMap(([k, [out, back]]) => [[out, relations.filter((r) => r.kind === k && !r.incoming)], [back, relations.filter((r) => r.kind === k && r.incoming)]])
    .filter(([, list]) => list.length);
  const row = { display: 'flex', alignItems: 'center', gap: 1, py: 1, borderBottom: '1px solid', borderColor: 'divider' };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {error && <Alert severity="error">{error}</Alert>}
      {data && !relations.length && <Typography variant="body2" color="text.secondary">No related documents.</Typography>}
      {groups.map(([label, list]) => (
        <Box key={label}>
          <Typography variant="subtitle2">{label}</Typography>
          {list.map((r) => (
            <Box key={r.relationId}>
              <Box sx={row}>
                <ButtonBase disabled={!r.id} onClick={() => onOpenDoc(r.id)} sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'left' }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" noWrap>{r.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.docNumber}{r.version ? ` · v${r.version}` : ''}</Typography>
                  </Box>
                </ButtonBase>
                {r.status && <StatusChip status={r.status} />}
                {r.mayEnd && <Button size="small" color="error" onClick={() => { setEnding(r.relationId); setReason(''); }}>End</Button>}
              </Box>
              {ending === r.relationId && (
                <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                  <TextField size="small" fullWidth required autoFocus label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Button size="small" variant="contained" color="error" disabled={busy || !reason.trim()} sx={{ whiteSpace: 'nowrap' }}
                          onClick={() => run(() => endRelationApi(doc.id, r.relationId, reason.trim()))}>End relation</Button>
                </Box>
              )}
            </Box>
          ))}
        </Box>
      ))}
      {data?.mayAdd && (adding ? (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <TextField select size="small" label="This document…" value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(KINDS).map(([k, [out]]) => <MenuItem key={k} value={k}>{out.toLowerCase()}</MenuItem>)}
          </TextField>
          <DocumentPicker label="Document" required value={other} onChange={setOther} />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            <Button size="small" variant="contained" disabled={busy || !other} onClick={() => run(() => addRelationApi(doc.id, other.id, kind))}>Add relation</Button>
          </Box>
        </Box>
      ) : <Box><Button size="small" variant="outlined" onClick={() => setAdding(true)}>Add relation</Button></Box>)}
      {records.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Quality records</Typography>
          {records.map((r) => (
            <ButtonBase key={r.recordType + r.recordId} component="a" href={`${RECORD_ROUTES[r.recordType]}?record=${r.recordId}`} target="_blank" rel="noopener noreferrer" sx={{ ...row, width: '100%', textAlign: 'left' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>{r.title}</Typography>
                <Typography variant="caption" color="text.secondary">{r.recordNumber} · v{r.version}</Typography>
              </Box>
            </ButtonBase>
          ))}
        </Box>
      )}
      {courses.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Trainings</Typography>
          {courses.map((c) => (
            <Box key={c.id} sx={row}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>{c.title}</Typography>
                <Typography variant="caption" color="text.secondary">{c.code}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
      )}
      {changes.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Change requests</Typography>
          {changes.map((c) => (
            <ButtonBase key={c.id} onClick={() => onOpenChange(c.id)} sx={{ ...row, width: '100%', textAlign: 'left' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>{c.reason}</Typography>
                <Typography variant="caption" color="text.secondary">{c.number} · {CHANGE_KINDS[c.kind]} · {c.requestedByName}</Typography>
              </Box>
              <ChangeChip change={c} />
            </ButtonBase>
          ))}
        </Box>
      )}
    </Box>
  );
};

export default RelatedTab;
