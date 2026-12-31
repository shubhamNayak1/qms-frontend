import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getHealthApi } from '../../api/healthApi';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip,
  TextField, MenuItem, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Switch,
  FormControlLabel, Divider,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Download as DownloadIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  AddCircleOutline as AddIcon,
  Edit as EditIcon,
  PlayArrow as RunIcon,
  Subscriptions as SubIcon,
} from '@mui/icons-material';
import {
  listReportSubscriptionsApi, saveReportSubscriptionApi,
  runReportSubscriptionApi, listReportSubscriptionRunsApi,
  downloadReportSubscriptionRunApi,
} from '../../api/reportSubscriptionApi';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 10D — /settings/report-subscriptions.
 *
 * Self-service — each user manages their own subscriptions. The
 * scheduler runs daily at 08:00 Asia/Kolkata, generates the report,
 * emails a download link, and stamps last_run_at + next_due_at.
 */

const KINDS = [
  { value: 'QMS_LOG',     label: 'QMS log'      },
  { value: 'QMS_SUMMARY', label: 'QMS summary'  },
  { value: 'MGMT_REVIEW', label: 'Mgmt review'  },
];
const RECORD_TYPES = ['CAPA', 'DEVIATION', 'INCIDENT', 'CHANGE_CONTROL', 'MARKET_COMPLAINT'];
const CADENCES = ['DAILY', 'WEEKLY', 'MONTHLY'];
const FORMATS  = ['PDF', 'XLSX', 'CSV'];
const DAYS_OF_WEEK = [
  { v: 1, l: 'Mon' }, { v: 2, l: 'Tue' }, { v: 3, l: 'Wed' },
  { v: 4, l: 'Thu' }, { v: 5, l: 'Fri' }, { v: 6, l: 'Sat' }, { v: 7, l: 'Sun' },
];

const emptyForm = () => ({
  id: null, name: '', enabled: true,
  reportKind: 'QMS_SUMMARY', recordType: 'CAPA',
  format: 'PDF', cadence: 'WEEKLY', dayOfWeek: 1, dayOfMonth: 1, windowDays: null,
});

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleString('en-GB');
};

const ReportSubscriptionsPage = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveErr, setSaveErr] = useState(null);

  // Runs panel for a selected subscription
  const [openRuns, setOpenRuns] = useState(null);
  const [runs, setRuns] = useState([]);
  const [runsBusy, setRunsBusy] = useState(false);
  const [mail, setMail] = useState(null);   // whether this installation can send e-mail
  useEffect(() => { getHealthApi().then((r) => setMail(!!r.data?.mail)).catch(() => {}); }, []);

  const [params] = useSearchParams();
  const highlightRunId = params.get('run');

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listReportSubscriptionsApi();
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subscriptions.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) =>
      (b.nextDueAt || '').localeCompare(a.nextDueAt || '')),
    [rows],
  );

  const openCreate = () => { setDialog(emptyForm()); setSaveErr(null); };
  const openEdit   = (row) => { setDialog({ ...row }); setSaveErr(null); };

  const handleSave = async () => {
    if (!dialog) return;
    setSaveBusy(true); setSaveErr(null);
    try {
      const payload = { ...dialog };
      if (payload.reportKind === 'MGMT_REVIEW') { payload.recordType = null; payload.cadence = 'MONTHLY'; }
      if (payload.cadence !== 'WEEKLY')  payload.dayOfWeek  = null;
      if (payload.cadence !== 'MONTHLY') payload.dayOfMonth = null;
      await saveReportSubscriptionApi(payload);
      setDialog(null);
      await refresh();
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Save failed.');
    } finally { setSaveBusy(false); }
  };

  // Subscriptions are never deleted: they are switched off and can be switched back on.
  const handleToggle = async (row) => {
    const turnOff = !!row.enabled;
    try {
      await saveReportSubscriptionApi({ ...row, enabled: !turnOff });
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.'));
    }
  };

  const handleRunNow = async (row) => {
    try {
      await runReportSubscriptionApi(row.id);
      await refresh();
      setOpenRuns(row);
    } catch (err) {
      setError(err.response?.data?.message || 'Run failed.');
    }
  };

  const loadRuns = useCallback(async (subId) => {
    setRunsBusy(true);
    try {
      const { data } = await listReportSubscriptionRunsApi(subId);
      setRuns(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load runs.');
    } finally { setRunsBusy(false); }
  }, []);

  useEffect(() => { if (openRuns) loadRuns(openRuns.id); }, [openRuns, loadRuns]);

  const handleDownload = async (run) => {
    try {
      const res = await downloadReportSubscriptionRunApi(run.id);
      const blob = res.data;
      const mime = run.mimeType || 'application/octet-stream';
      const ext = mime.includes('pdf') ? 'pdf' : mime.includes('spreadsheet') ? 'xlsx' : mime.includes('csv') ? 'csv' : 'bin';
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `report-${run.id}.${ext}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Download failed.');
    }
  };

  // Deep-link from the email: ?run=<id> → open its parent's runs panel.
  useEffect(() => {
    if (!highlightRunId || rows.length === 0 || openRuns) return;
    (async () => {
      for (const sub of rows) {
        try {
          const { data } = await listReportSubscriptionRunsApi(sub.id);
          const list = data?.data || [];
          if (list.find(r => String(r.id) === String(highlightRunId))) {
            setOpenRuns(sub);
            return;
          }
        } catch { /* ignore */ }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightRunId, rows]);

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <SubIcon color="primary" />
        <Typography variant="h6" sx={{ flexGrow: 1 }}>Report subscriptions</Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={refresh} size="small" disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
          New subscription
        </Button>
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        The reports are made every day at 08:00 and stay in this list.{' '}
        {mail === false ? 'No mail server is set up on this installation, so you do not get an e-mail. Open this page to download them.'
          : 'You get an e-mail with a link to each new report.'}
      </Alert>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Report</TableCell>
              <TableCell>Cadence</TableCell>
              <TableCell>Format</TableCell>
              <TableCell>Enabled</TableCell>
              <TableCell>Next due</TableCell>
              <TableCell>Last run</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && <SkeletonTableRows rows={5} cols={8} />}
            {!loading && sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                  No subscriptions yet — click "New subscription" to create one.
                </TableCell>
              </TableRow>
            )}
            {sorted.map(row => (
              <TableRow key={row.id} hover>
                <TableCell><b>{row.name}</b></TableCell>
                <TableCell>
                  <Chip size="small" label={row.reportKind} />
                  {row.recordType && <Chip size="small" label={row.recordType} sx={{ ml: 0.5 }} variant="outlined" />}
                </TableCell>
                <TableCell>
                  {row.cadence}
                  {row.cadence === 'WEEKLY'  && row.dayOfWeek  && ` · ${DAYS_OF_WEEK.find(d => d.v === row.dayOfWeek)?.l || row.dayOfWeek}`}
                  {row.cadence === 'MONTHLY' && row.dayOfMonth && ` · day ${row.dayOfMonth}`}
                </TableCell>
                <TableCell>{row.format}</TableCell>
                <TableCell>{row.enabled ? <Chip size="small" color="success" label="On" /> : <Chip size="small" label="Off" />}</TableCell>
                <TableCell>{formatDateTime(row.nextDueAt)}</TableCell>
                <TableCell>{formatDateTime(row.lastRunAt)}</TableCell>
                <TableCell align="right">
                  <Tooltip title="View runs">
                    <IconButton size="small" onClick={() => setOpenRuns(row)}>
                      <DownloadIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Run now">
                    <IconButton size="small" onClick={() => handleRunNow(row)}>
                      <RunIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => openEdit(row)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={row.enabled ? 'Disable' : 'Enable'}>
                    <IconButton size="small" color={row.enabled ? 'error' : 'success'} onClick={() => handleToggle(row)}
                                aria-label={`${row.enabled ? 'Disable' : 'Enable'} ${row.name}`}>
                      {row.enabled ? <DisableIcon fontSize="small" /> : <EnableIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* New / edit dialog */}
      <Dialog open={!!dialog} onClose={() => setDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{dialog?.id ? 'Edit subscription' : 'New subscription'}</DialogTitle>
        <DialogContent>
          {dialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              {saveErr && <Alert severity="error">{saveErr}</Alert>}
              <TextField
                label="Name" size="small" fullWidth
                value={dialog.name}
                onChange={e => setDialog(d => ({ ...d, name: e.target.value }))}
                helperText="Shown in the subject line of the email."
              />
              <TextField
                label="Report" select size="small" fullWidth
                value={dialog.reportKind}
                onChange={e => setDialog(d => ({ ...d, reportKind: e.target.value }))}
              >
                {KINDS.map(k => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
              </TextField>
              {dialog.reportKind !== 'MGMT_REVIEW' && (
                <TextField
                  label="Record type" select size="small" fullWidth
                  value={dialog.recordType || ''}
                  onChange={e => setDialog(d => ({ ...d, recordType: e.target.value }))}
                >
                  {RECORD_TYPES.map(r => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                </TextField>
              )}
              <TextField
                label="Format" select size="small" fullWidth
                value={dialog.format}
                onChange={e => setDialog(d => ({ ...d, format: e.target.value }))}
              >
                {FORMATS.map(f => <MenuItem key={f} value={f}>{f}</MenuItem>)}
              </TextField>
              {dialog.reportKind !== 'MGMT_REVIEW' && (
                <TextField
                  label="Cadence" select size="small" fullWidth
                  value={dialog.cadence}
                  onChange={e => setDialog(d => ({ ...d, cadence: e.target.value }))}
                >
                  {CADENCES.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                </TextField>
              )}
              {dialog.reportKind !== 'MGMT_REVIEW' && dialog.cadence === 'WEEKLY' && (
                <TextField
                  label="Day of week" select size="small" fullWidth
                  value={dialog.dayOfWeek || 1}
                  onChange={e => setDialog(d => ({ ...d, dayOfWeek: Number(e.target.value) }))}
                >
                  {DAYS_OF_WEEK.map(d => <MenuItem key={d.v} value={d.v}>{d.l}</MenuItem>)}
                </TextField>
              )}
              {dialog.reportKind !== 'MGMT_REVIEW' && dialog.cadence === 'MONTHLY' && (
                <TextField
                  label="Day of month (1-28)" type="number" size="small" fullWidth
                  inputProps={{ min: 1, max: 28 }}
                  value={dialog.dayOfMonth || 1}
                  onChange={e => setDialog(d => ({ ...d, dayOfMonth: Number(e.target.value) }))}
                />
              )}
              {dialog.reportKind === 'QMS_LOG' && (
                <TextField
                  label="Trailing window (days)" type="number" size="small" fullWidth
                  helperText="How many days back the log covers. Blank = cadence-appropriate default."
                  value={dialog.windowDays || ''}
                  onChange={e => setDialog(d => ({
                    ...d,
                    windowDays: e.target.value ? Number(e.target.value) : null,
                  }))}
                />
              )}
              <FormControlLabel
                control={
                  <Switch
                    checked={!!dialog.enabled}
                    onChange={e => setDialog(d => ({ ...d, enabled: e.target.checked }))}
                  />
                }
                label="Enabled"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={saveBusy}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saveBusy || !dialog?.name || !dialog?.reportKind}>
            {saveBusy ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Runs dialog */}
      <Dialog open={!!openRuns} onClose={() => setOpenRuns(null)} maxWidth="md" fullWidth>
        <DialogTitle>
          Runs — {openRuns?.name}
        </DialogTitle>
        <DialogContent>
          {runsBusy && <Typography variant="body2">Loading…</Typography>}
          {!runsBusy && runs.length === 0 && (
            <Typography variant="body2" color="text.secondary">No runs yet.</Typography>
          )}
          <Divider sx={{ my: 1 }} />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>#</TableCell>
                <TableCell>When</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Size</TableCell>
                <TableCell align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {runs.map(run => (
                <TableRow
                  key={run.id}
                  hover
                  sx={String(run.id) === String(highlightRunId)
                    ? { bgcolor: 'action.selected' } : undefined}
                >
                  <TableCell>{run.id}</TableCell>
                  <TableCell>{formatDateTime(run.generatedAt)}</TableCell>
                  <TableCell>
                    <Chip size="small"
                      label={run.status}
                      color={run.status === 'FAILED' ? 'error' : run.status === 'EMAILED' ? 'success' : 'default'} />
                    {run.errorMessage && (
                      <Typography variant="caption" color="error" display="block">
                        {run.errorMessage}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{run.sizeBytes ? `${Math.round(run.sizeBytes / 1024)} KB` : '—'}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={run.body == null && run.status === 'FAILED' ? 'No payload' : 'Download'}>
                      <span>
                        <IconButton
                          size="small"
                          onClick={() => handleDownload(run)}
                          disabled={run.status === 'FAILED'}
                        >
                          <DownloadIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenRuns(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ReportSubscriptionsPage;
