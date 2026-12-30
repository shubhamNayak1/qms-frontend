import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, MenuItem, TextField, Typography,
} from '@mui/material';
import { FileCopy as CopyIcon, Search as SearchIcon } from '@mui/icons-material';
import DataTable from '../../components/DataTable';
import { EmptyState, Segmented, UI } from '../../components/ui';
import { declineCopyRequestApi, getCopyCountsApi, getCopyRegisterApi, getCopyRequestsApi, getMyCopiesApi } from '../../api/dmsApi';
import { formatDate } from '../../utils/helpers';
import { COPY_TYPES, CopyChip, CopyDialog, IssueCopyDialog, copyTypeLabel, placeOf } from './CopyViews';
import { fmtDocDate } from './DmsViews';

const mono = { fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' };
const REQUEST = { OPEN: 'Waiting', ISSUED: 'Issued', DECLINED: 'Declined' };

const DeclineDialog = ({ request, onClose, onDone }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(''); setError(null); }, [request]);
  const save = async () => {
    setBusy(true); setError(null);
    try { await declineCopyRequestApi(request, reason.trim()); onClose(); onDone('Request declined.'); }
    catch (err) { setError(err.response?.data?.message || 'This was not saved.'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!request} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Decline request</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Reason" required fullWidth size="small" multiline rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" color="error" onClick={save} disabled={busy || !reason.trim()}>Decline</Button>
      </DialogActions>
    </Dialog>
  );
};

/** The copy register for people who manage copies; everyone else sees the copies they keep. */
const CopiesPanel = ({ register, canIssue, onOpenDoc, onChanged }) => {
  const [show, setShow] = useState(register ? 'open' : 'mine');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copy, setCopy] = useState(null);
  const [issue, setIssue] = useState(null);
  const [decline, setDecline] = useState(null);
  const requests = show === 'requests' || show === 'asked';
  const filtered = !requests && show !== 'mine';

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (register) getCopyCountsApi().then(({ data }) => setCounts(data?.data || {})).catch(() => {});
      if (requests || show === 'mine') {
        const { data } = await (requests ? getCopyRequestsApi(show === 'asked') : getMyCopiesApi());
        setRows(data?.data || []); setTotal((data?.data || []).length);
      } else {
        const { data } = await getCopyRegisterApi({ page, size, ...(show !== 'all' && { show }), ...(type && { type }), ...(search.trim() && { search: search.trim() }) });
        setRows(data?.data?.content || []); setTotal(data?.data?.totalElements || 0);
      }
    } catch (err) {
      setRows([]); setTotal(0);
      setError(err.response?.data?.message || 'The copies could not be loaded.');
    } finally { setLoading(false); }
  }, [register, requests, show, page, size, type, search]);
  useEffect(() => { const t = setTimeout(load, search ? 250 : 0); return () => clearTimeout(t); }, [load, search]);
  const changed = (text) => { load(); onChanged(text); };

  const copyColumns = [
    { field: 'copyNumber', headerName: 'Copy', minWidth: 260, renderCell: (r) => (
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" component="div" sx={mono} noWrap>{r.copyNumber}</Typography>
        <Typography variant="body2" sx={{ maxWidth: 320 }} noWrap title={r.title}>{r.title}</Typography>
      </Box>) },
    { field: 'version', headerName: 'Version', minWidth: 70, renderCell: (r) => <Typography variant="body2">v{r.version}</Typography> },
    { field: 'type', headerName: 'Type', minWidth: 120, renderCell: (r) => (
      <Typography variant="body2">{copyTypeLabel(r.type)}{r.medium === 'ELECTRONIC' ? ', electronic' : ''}</Typography>) },
    { field: 'place', headerName: 'Keeper and place', minWidth: 180, renderCell: (r) => <Typography variant="body2">{placeOf(r) || '—'}</Typography> },
    { field: 'issuedAt', headerName: 'Issued', minWidth: 110, renderCell: (r) => <Typography variant="body2" noWrap>{formatDate(r.issuedAt)}</Typography> },
    { field: 'status', headerName: 'Status', minWidth: 140, renderCell: (r) => (
      <Box>
        <CopyChip copy={r} />
        {r.status === 'RECALLED' && <Typography variant="caption" color="text.secondary" component="div" noWrap>by {fmtDocDate(r.returnBy)}</Typography>}
        {r.status === 'ISSUED' && r.actions.includes('receive') && <Typography variant="caption" color="warning.dark" component="div" noWrap>Confirm receipt</Typography>}
      </Box>) },
  ];
  const requestColumns = [
    { field: 'docNumber', headerName: 'Document', minWidth: 260, renderCell: (r) => (
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" component="div" sx={mono} noWrap>{r.docNumber} v{r.version}</Typography>
        <Typography variant="body2" sx={{ maxWidth: 320 }} noWrap title={r.title}>{r.title}</Typography>
      </Box>) },
    { field: 'quantity', headerName: 'Copies', minWidth: 60 },
    { field: 'requestedByName', headerName: 'Asked by', minWidth: 130, renderCell: (r) => (
      <Box><Typography variant="body2">{r.requestedByName}</Typography><Typography variant="caption" color="text.secondary">{formatDate(r.requestedAt)}</Typography></Box>) },
    { field: 'reason', headerName: 'Reason and place', minWidth: 200, renderCell: (r) => (
      <Box><Typography variant="body2">{r.reason}</Typography><Typography variant="caption" color="text.secondary">{r.location}</Typography></Box>) },
    { field: 'status', headerName: show === 'asked' ? 'Answer' : '', minWidth: 170, align: show === 'asked' ? 'left' : 'right', renderCell: (r) => (show === 'asked' ? (
      <Typography variant="body2">{REQUEST[r.status]}{r.decisionNote ? `: ${r.decisionNote}` : ''}</Typography>
    ) : canIssue && (
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Button size="small" color="error" onClick={(e) => { e.stopPropagation(); setDecline(r); }}>Decline</Button>
        <Button size="small" variant="contained" disabled={r.documentStatus !== 'EFFECTIVE'}
                onClick={(e) => { e.stopPropagation(); setIssue(r); }}>Issue</Button>
      </Box>)) },
  ];

  const options = [
    ...(register ? [
      { value: 'open', label: 'Outstanding', count: counts.open },
      { value: 'recalled', label: 'Recalled', count: counts.recalled || undefined },
      { value: 'overdue', label: 'Overdue', count: counts.overdue || undefined, tone: 'alert' },
      { value: 'closed', label: 'Closed' }, { value: 'all', label: 'All' },
      { value: 'requests', label: 'Requests', count: counts.requests || undefined, tone: 'alert' },
    ] : []),
    { value: 'mine', label: 'My copies' },
    { value: 'asked', label: 'My requests' },
  ];

  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid', borderColor: UI.hairline }}>
          <Segmented ariaLabel="Copies" value={show} onChange={(v) => { setRows([]); setLoading(true); setShow(v); setPage(0); }} options={options} size="sm" />
          {filtered && (
            <>
              <TextField size="small" placeholder="Copy number, keeper or place…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                         sx={{ width: { xs: '100%', sm: 260 } }}
                         InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
              <TextField select size="small" label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(0); }} sx={{ minWidth: 150 }}>
                <MenuItem value="">All types</MenuItem>
                {COPY_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
              </TextField>
            </>
          )}
        </Box>
        <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
          <DataTable columns={requests ? requestColumns : copyColumns} loading={loading} totalCount={total}
                     rows={filtered ? rows : rows.slice(page * size, (page + 1) * size)} page={page} rowsPerPage={size}
                     onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(+e.target.value); setPage(0); }}
                     onRowClick={(r) => (requests ? onOpenDoc(r.documentId) : setCopy(r))}
                     emptyContent={<EmptyState icon={<CopyIcon />} title={requests ? 'No requests' : 'No copies here'}
                                               text={requests ? 'Requests for controlled copies appear here.'
                                                 : show === 'mine' ? 'Copies issued to you appear here.' : 'Issue a copy from an effective document.'} />} />
        </Box>
      </Card>
      <CopyDialog copy={copy} onClose={() => setCopy(null)} onChanged={changed} onOpenDoc={onOpenDoc} />
      <IssueCopyDialog open={!!issue} request={issue} doc={issue && { id: issue.documentId, docNumber: issue.docNumber, version: issue.version }}
                       onClose={() => setIssue(null)} onDone={changed} />
      <DeclineDialog request={decline} onClose={() => setDecline(null)} onDone={changed} />
    </>
  );
};

export default CopiesPanel;
