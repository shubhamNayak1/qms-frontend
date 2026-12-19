import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip,
  TextField, MenuItem, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Download as DownloadIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  AddCircleOutline as AddIcon,
  Assessment as PackIcon,
} from '@mui/icons-material';
import {
  listManagementReviewsApi, generateManagementReviewApi,
  disableManagementReviewApi, enableManagementReviewApi, downloadManagementReviewApi,
} from '../../api/managementReviewApi';
import { useAuth } from '../../store/AuthContext';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 10B — Admin Management Review tab.
 *
 * QA_MANAGER+ gated on the server. Lists previously generated KPI packs
 * and lets operators trigger an ad-hoc run for any [from, to] window.
 * The monthly run is on a 06:00 Asia/Kolkata cron on the 1st of each
 * month; nothing needs clicking to keep the stream going.
 *
 * Each row carries a summary string (raised/closed/openEnd/avgDays/
 * highRisk) that we parse into chips — no PDF open needed for a
 * glance.
 */

const KINDS = ['AD_HOC', 'MONTHLY', 'QUARTERLY'];

const parseSummary = (s) => {
  if (!s) return {};
  const out = {};
  for (const token of s.split('\t')) {
    const eq = token.indexOf('=');
    if (eq > 0) out[token.slice(0, eq)] = token.slice(eq + 1);
  }
  return out;
};

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString('en-GB');
};

const todayISO  = () => new Date().toISOString().slice(0, 10);
const monthAgo  = () => {
  const d = new Date(); d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
};

const AdminManagementReviewTab = () => {
  // Generate / delete are limited server-side to SUPER_ADMIN, QA_HEAD, QA_MANAGER.
  const { hasRole } = useAuth();
  const canGenerate = ['SUPER_ADMIN', 'QA_HEAD', 'QA_MANAGER'].some((r) => hasRole(r));
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [gen, setGen]         = useState(null);        // dialog state
  const [genBusy, setGenBusy] = useState(false);
  const [genErr, setGenErr]   = useState(null);
  const [downloading, setDownloading] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listManagementReviewsApi();
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reviews.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const openGenerate = () => {
    setGen({ from: monthAgo(), to: todayISO(), kind: 'AD_HOC' });
    setGenErr(null);
  };

  const handleGenerate = async () => {
    if (!gen) return;
    setGenBusy(true); setGenErr(null);
    try {
      await generateManagementReviewApi(gen);
      setGen(null);
      await refresh();
    } catch (err) {
      setGenErr(err.response?.data?.message || 'Generation failed.');
    } finally { setGenBusy(false); }
  };

  const handleDownload = async (row) => {
    setDownloading(row.id);
    try {
      const res = await downloadManagementReviewApi(row.id);
      const blob = res.data;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${row.reportNumber || 'management-review'}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Download failed.');
    } finally { setDownloading(null); }
  };

  // Packs are never deleted: a disabled pack stays listed (and downloadable) and can be enabled again.
  const handleToggle = async (row) => {
    const turnOff = !row.disabled;
    if (turnOff && !window.confirm(`Disable ${row.reportNumber}? It stays listed and can be enabled again.`)) return;
    try {
      await (turnOff ? disableManagementReviewApi(row.id) : enableManagementReviewApi(row.id));
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.'));
    }
  };

  const sorted = useMemo(
    () => [...rows].sort((a, b) =>
      (b.periodTo || '').localeCompare(a.periodTo || '')),
    [rows],
  );

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <PackIcon color="primary" />
        <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
          Management Review KPI packs
        </Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={refresh} size="small" disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {canGenerate && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openGenerate}
          >
            Generate now
          </Button>
        )}
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        The monthly pack is generated automatically at 06:00 on the 1st
        covering the previous calendar month. Use "Generate now" for an
        ad-hoc window (quarterly reviews, inspection packs, etc.).
      </Alert>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Report #</TableCell>
              <TableCell>Window</TableCell>
              <TableCell>Kind</TableCell>
              <TableCell>Generated</TableCell>
              <TableCell>KPIs</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && <SkeletonTableRows rows={5} cols={6} />}
            {!loading && sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                  No reviews yet — click "Generate now" to produce the first pack.
                </TableCell>
              </TableRow>
            )}
            {sorted.map(row => {
              const s = parseSummary(row.summaryJson);
              return (
                <TableRow key={row.id} hover sx={row.disabled ? { '& td': { color: 'text.disabled' } } : undefined}>
                  <TableCell>
                    <b>{row.reportNumber}</b>
                    {row.disabled && <Chip size="small" variant="outlined" label="Disabled" sx={{ ml: 1, height: 20, fontSize: 11 }} />}
                  </TableCell>
                  <TableCell>
                    {formatDate(row.periodFrom)} — {formatDate(row.periodTo)}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={row.kind} />
                  </TableCell>
                  <TableCell>
                    {formatDate(row.generatedAt)}
                    <br />
                    <Typography variant="caption" color="text.secondary">
                      {row.generatedByName || '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap">
                      {s.raised !== undefined && <Chip size="small" label={`raised ${s.raised}`} />}
                      {s.closed !== undefined && <Chip size="small" label={`closed ${s.closed}`} color="success" variant="outlined" />}
                      {s.openEnd !== undefined && <Chip size="small" label={`open ${s.openEnd}`} variant="outlined" />}
                      {s.avgDays !== undefined && <Chip size="small" label={`avg ${s.avgDays}d`} variant="outlined" />}
                      {s.highRisk !== undefined && Number(s.highRisk) > 0 && (
                        <Chip size="small" label={`high-risk ${s.highRisk}`} color="warning" />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Download PDF">
                      <span>
                        <IconButton
                          size="small"
                          onClick={() => handleDownload(row)}
                          disabled={downloading === row.id}
                        >
                          <DownloadIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    {canGenerate && <Tooltip title={row.disabled ? 'Enable' : 'Disable'}>
                      <IconButton
                        size="small"
                        color={row.disabled ? 'success' : 'error'}
                        onClick={() => handleToggle(row)}
                        aria-label={`${row.disabled ? 'Enable' : 'Disable'} ${row.reportNumber}`}
                      >
                        {row.disabled ? <EnableIcon fontSize="small" /> : <DisableIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>

      <Dialog open={!!gen} onClose={() => setGen(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Generate Management Review</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {genErr && <Alert severity="error">{genErr}</Alert>}
            <TextField
              label="From"
              type="date"
              size="small"
              value={gen?.from || ''}
              onChange={e => setGen(g => ({ ...g, from: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              label="To"
              type="date"
              size="small"
              value={gen?.to || ''}
              onChange={e => setGen(g => ({ ...g, to: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              label="Kind"
              select
              size="small"
              value={gen?.kind || 'AD_HOC'}
              onChange={e => setGen(g => ({ ...g, kind: e.target.value }))}
              fullWidth
            >
              {KINDS.map(k => <MenuItem key={k} value={k}>{k}</MenuItem>)}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGen(null)} disabled={genBusy}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleGenerate}
            disabled={genBusy || !gen?.from || !gen?.to}
          >
            {genBusy ? 'Generating…' : 'Generate'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminManagementReviewTab;
