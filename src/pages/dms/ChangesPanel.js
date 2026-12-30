import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Typography } from '@mui/material';
import { Add as AddIcon, ChangeCircle as ChangeIcon } from '@mui/icons-material';
import DataTable from '../../components/DataTable';
import { EmptyState, Segmented, UI } from '../../components/ui';
import { getChangesApi, getDocumentByIdApi } from '../../api/dmsApi';
import { formatDate } from '../../utils/helpers';
import { fmtDocDate } from './DmsViews';
import { AskChangeDialog, CHANGE_CATEGORIES, CHANGE_KINDS, ChangeChip, ChangeDialog, NumbersDialog, UrgentChip } from './ChangeViews';
import UploadDocumentDialog from './UploadDocumentDialog';

/** Requests to create, change or retire documents. */
const ChangesPanel = ({ toDo, canAsk, seesNumbers, canReserve, changeId, onChoose, onOpenDoc, onChanged }) => {
  const [show, setShow] = useState(toDo ? 'todo' : 'open');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [asking, setAsking] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const [upload, setUpload] = useState(null);   // { request, current }

  const load = useCallback(() => {
    setLoading(true); setError(null);
    return getChangesApi({ show }).then(({ data }) => setRows(data?.data || []))
      .catch((err) => { setRows([]); setError(err.response?.data?.message || 'The requests could not be loaded.'); }).finally(() => setLoading(false));
  }, [show]);
  useEffect(() => { load(); }, [load]);
  const changed = (text) => { load(); onChanged(text); };
  const startUpload = async (request) => {
    try {
      const current = request.kind === 'NEW' ? null : (await getDocumentByIdApi(request.currentId)).data?.data;
      onChoose(null); setUpload({ request, current });
    } catch { setError('The document could not be opened.'); }
  };

  const columns = [
    { field: 'title', headerName: 'Request', minWidth: 280, renderCell: (r) => (
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" component="div" sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }} noWrap>{r.number}</Typography>
        <Typography variant="body2" sx={{ maxWidth: 340 }} noWrap title={r.title}>{r.title}</Typography>
      </Box>) },
    { field: 'kind', headerName: 'Kind', minWidth: 120, renderCell: (r) => <Box><Typography variant="body2">{CHANGE_KINDS[r.kind]}</Typography><Typography variant="caption" color="text.secondary">{CHANGE_CATEGORIES[r.category]}</Typography></Box> },
    { field: 'requestedByName', headerName: 'Asked by', minWidth: 120, renderCell: (r) => (
      <Box><Typography variant="body2">{r.requestedByName}</Typography><Typography variant="caption" color="text.secondary">{formatDate(r.requestedAt)}</Typography></Box>) },
    { field: 'wantedBy', headerName: 'Needed by', minWidth: 110, renderCell: (r) => <Typography variant="body2" noWrap>{r.wantedBy ? fmtDocDate(r.wantedBy) : '—'}</Typography> },
    { field: 'status', headerName: 'Status', minWidth: 170, renderCell: (r) => (
      <Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}><ChangeChip change={r} />{r.urgent && <UrgentChip />}</Box>
        {r.status === 'DEFERRED' && <Typography variant="caption" component="div" color="text.secondary" noWrap>until {fmtDocDate(r.deferredUntil)}</Typography>}
        {r.status === 'ACCEPTED' && r.openActions > 0 && (
          <Typography variant="caption" component="div" color={r.overdue ? 'error' : 'text.secondary'} noWrap>{r.openActions} open action{r.openActions === 1 ? '' : 's'}{r.overdue ? ', overdue' : ''}</Typography>
        )}
      </Box>) },
  ];
  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid', borderColor: UI.hairline }}>
          <Segmented ariaLabel="Change requests" size="sm" value={show} onChange={(v) => { setRows([]); setShow(v); setPage(0); }}
                     options={[{ value: 'todo', label: 'For me', count: toDo || undefined, tone: 'alert' }, { value: 'open', label: 'Running' }, { value: 'closed', label: 'Closed' }]} />
          <Box sx={{ flex: 1 }} />
          {seesNumbers && <Button size="small" onClick={() => setNumbers(true)}>Reserved numbers</Button>}
          {canAsk && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setAsking(true)}>Ask for a change</Button>}
        </Box>
        <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
          <DataTable columns={columns} loading={loading} totalCount={rows.length} rows={rows.slice(page * size, (page + 1) * size)} page={page} rowsPerPage={size}
                     onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(+e.target.value); setPage(0); }} onRowClick={(r) => onChoose(r.id)}
                     emptyContent={<EmptyState icon={<ChangeIcon />} title={show === 'todo' ? 'Nothing waits for you' : 'No requests here'}
                                               text="Ask for a change when a document is wrong, outdated or missing." />} />
        </Box>
      </Card>
      <ChangeDialog id={changeId} onClose={() => onChoose(null)} onChanged={changed} onOpenDoc={onOpenDoc} onUpload={startUpload} />
      <AskChangeDialog open={asking} onClose={() => setAsking(false)} onDone={changed} />
      <NumbersDialog open={numbers} canReserve={canReserve} onClose={() => setNumbers(false)} />
      <UploadDocumentDialog open={!!upload} request={upload?.request} newVersionFor={upload?.current || null} onClose={() => setUpload(null)}
                            onUploaded={() => changed('Uploaded as a draft and linked to the request.')} />
    </>
  );
};

export default ChangesPanel;
