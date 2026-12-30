import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography,
} from '@mui/material';
import { getTrailReviewsApi, searchAuditLogsApi, signTrailReviewApi } from '../../api/auditApi';
import { formatDate } from '../../utils/helpers';

const day = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const words = (s) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const RESULTS = { NO_FINDINGS: 'No findings', FINDINGS: 'With findings' };

/** What the filters of the trail cover, in words. */
const scopeOf = (r) => [r.module ? words(r.module) : 'All areas', r.action && words(r.action), r.username && `user ${r.username}`].filter(Boolean).join(', ');

/** Signs for exactly the entries the trail shows: its period and its filters. */
export const SignReviewDialog = ({ open, scope, onClose, onSigned }) => {
  const [count, setCount] = useState(null);
  const [result, setResult] = useState('');
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!open) return;
    setCount(null); setResult(''); setRemark(''); setError(null);
    const { from, to, ...filters } = scope;
    searchAuditLogsApi({ ...filters, from: `${from}T00:00:00`, to: `${to}T23:59:59.999`, page: 0, size: 1 }).then(({ data }) => setCount(data?.data?.totalElements ?? 0)).catch(() => setCount(0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const save = async () => {
    setBusy(true); setError(null);
    try { await signTrailReviewApi({ ...scope, result, remark: remark.trim() }); onClose(); onSigned(); }
    catch (err) { setError(err.response?.data?.message || 'The review was not saved.'); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Sign off review</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {open && (
          <Box>
            <Typography variant="body2" fontWeight={600}>{day(scope.from)} to {day(scope.to)}</Typography>
            <Typography variant="body2" color="text.secondary">{scopeOf(scope)} · {count === null ? '…' : `${count} ${count === 1 ? 'entry' : 'entries'}`}</Typography>
          </Box>
        )}
        <TextField select size="small" required label="Result" value={result} onChange={(e) => setResult(e.target.value)}>
          {Object.entries(RESULTS).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
        </TextField>
        <TextField size="small" required multiline rows={3} label={result === 'FINDINGS' ? 'What you found, and what happens next' : 'What you checked'}
                   value={remark} onChange={(e) => setRemark(e.target.value)} inputProps={{ maxLength: 2000 }} />
        <Typography variant="caption" color="text.secondary">A signed review stays as it is. It can't be changed or taken back.</Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !count || !result || !remark.trim()}>Sign off</Button>
      </DialogActions>
    </Dialog>
  );
};

/** Every signed review, newest first. */
const TrailReviews = () => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { getTrailReviewsApi().then(({ data }) => setRows(data?.data || [])).catch((err) => { setRows([]); setError(err.response?.data?.message || 'The reviews could not be loaded.'); }); }, []);
  return (
    <Card sx={{ overflow: 'hidden' }}>
      {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}
      <TableContainer>
        <Table size="small">
          <TableHead><TableRow>{['Period', 'What was reviewed', 'Entries', 'Result', 'Remark', 'Signed by'].map((h) => <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {(rows || []).map((r) => (
              <TableRow key={r.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{day(r.from)} to {day(r.to)}</TableCell>
                <TableCell>{scopeOf(r)}</TableCell>
                <TableCell>{r.entries}{r.failedEntries ? ` (${r.failedEntries} failed)` : ''}</TableCell>
                <TableCell><Chip size="small" label={RESULTS[r.result]} color={r.result === 'FINDINGS' ? 'warning' : 'success'} variant="outlined" /></TableCell>
                <TableCell sx={{ minWidth: 200, whiteSpace: 'pre-wrap' }}>{r.remark}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.reviewedByName}<Typography variant="caption" component="div" color="text.secondary">{formatDate(r.reviewedAt)}</Typography></TableCell>
              </TableRow>
            ))}
            {rows && !rows.length && !error && (
              <TableRow><TableCell colSpan={6} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>No review was signed yet. Choose a period in the activity trail, look at its entries and sign off.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
};

export default TrailReviews;
