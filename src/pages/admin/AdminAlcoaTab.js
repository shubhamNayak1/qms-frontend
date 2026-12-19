import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogContent, DialogTitle,
  IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow,
  Tooltip, Typography,
} from '@mui/material';
import {
  Close as CloseIcon, PlayArrow as RunIcon, Refresh as RefreshIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import {
  listAlcoaFindingsApi, listAlcoaRunsApi, runAlcoaNowApi,
} from '../../api/complianceApi';
import { RowsSkeleton } from '../../components/ui';

/**
 * Phase 4 Stage 7O — ALCOA+ self-audit viewer.
 *
 * Lists past audit runs, lets an operator trigger one on demand,
 * and drills into per-finding detail with the nine-principle chip.
 */

const sevColor = (s) => ({ INFO: 'info', WARN: 'warning', FAIL: 'error' }[s] || 'default');

const PRINCIPLE_LABEL = {
  ATTRIBUTABLE:    'Attributable',
  LEGIBLE:         'Legible',
  CONTEMPORANEOUS: 'Contemporaneous',
  ORIGINAL:        'Original',
  ACCURATE:        'Accurate',
  COMPLETE:        'Complete',
  CONSISTENT:      'Consistent',
  ENDURING:        'Enduring',
  AVAILABLE:       'Available',
};

const FindingsDialog = ({ run, open, onClose }) => {
  const [rows, setRows]  = useState([]);
  const [loading, setLoad] = useState(false);
  const [error, setError]  = useState(null);
  useEffect(() => {
    if (!open || !run) return;
    setLoad(true);
    listAlcoaFindingsApi(run.id)
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoad(false));
  }, [open, run]);
  if (!run) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        Run #{run.id} — findings
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading && <RowsSkeleton rows={4} />}
        {error   && <Alert severity="error">{error}</Alert>}
        {!loading && !error && rows.length === 0 && (
          <Typography color="text.secondary">
            No findings — all checks passed for this run.
          </Typography>
        )}
        {!loading && rows.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Principle</TableCell>
                <TableCell>Check</TableCell>
                <TableCell>Severity</TableCell>
                <TableCell align="right">Affected</TableCell>
                <TableCell>Message</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((f) => (
                <TableRow key={f.id} hover>
                  <TableCell>
                    <Chip size="small" variant="outlined"
                          label={PRINCIPLE_LABEL[f.principle] || f.principle} />
                  </TableCell>
                  <TableCell><code style={{ fontSize: 12 }}>{f.checkKey}</code></TableCell>
                  <TableCell>
                    <Chip size="small" label={f.severity} color={sevColor(f.severity)} />
                  </TableCell>
                  <TableCell align="right">{f.affectedCount}</TableCell>
                  <TableCell>
                    <Typography variant="body2" title={f.message}>{f.message}</Typography>
                    {f.sampleJson && (
                      <Typography variant="caption" sx={{
                        display: 'block', fontFamily: 'monospace',
                        whiteSpace: 'pre-wrap', color: 'text.secondary',
                        maxHeight: 80, overflow: 'auto',
                      }}>{f.sampleJson}</Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
};

const AdminAlcoaTab = () => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [running, setRunning] = useState(false);
  const [inspect, setInspect] = useState(null);

  const reload = useCallback(() => {
    setLoading(true); setError(null);
    listAlcoaRunsApi()
      .then(({ data }) => setRows(data?.data || data || []))
      .catch((e) => setError(e.response?.data?.message || e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(reload, [reload]);

  const handleRunNow = () => {
    setRunning(true);
    runAlcoaNowApi()
      .then(reload)
      .catch((e) => alert(e.response?.data?.message || e.message))
      .finally(() => setRunning(false));
  };

  return (
    <Box sx={{ p: 3 }}>
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" fontWeight={700}>ALCOA+ self-audit</Typography>
            <Typography variant="body2" color="text.secondary">
              Data-integrity sweep across the nine ALCOA+ principles.
              Scheduler runs nightly; Run now for an on-demand check.
            </Typography>
          </Box>
          <Tooltip title="Reload"><IconButton size="small" onClick={reload}>
            <RefreshIcon fontSize="small" /></IconButton></Tooltip>
          <Button variant="contained" startIcon={<RunIcon />}
                  onClick={handleRunNow} disabled={running}>
            {running ? 'Running…' : 'Run now'}
          </Button>
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        {loading && <RowsSkeleton rows={4} />}
        {!loading && rows.length === 0 && (
          <Typography color="text.secondary">No audit runs recorded yet.</Typography>
        )}
        {!loading && rows.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Run</TableCell>
                <TableCell>Started</TableCell>
                <TableCell>Duration</TableCell>
                <TableCell>Triggered by</TableCell>
                <TableCell align="right">Checks</TableCell>
                <TableCell align="right">Info</TableCell>
                <TableCell align="right">Warn</TableCell>
                <TableCell align="right">Fail</TableCell>
                <TableCell align="right">Findings</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell>#{r.id}</TableCell>
                  <TableCell>{r.startedAt?.replace('T',' ').slice(0,19) || '—'}</TableCell>
                  <TableCell>{r.durationMs != null ? `${r.durationMs} ms` : '—'}</TableCell>
                  <TableCell>{r.triggeredBy || '—'}</TableCell>
                  <TableCell align="right">{r.checksRun}</TableCell>
                  <TableCell align="right">
                    {r.findingsInfo > 0
                      ? <Chip size="small" label={r.findingsInfo} color="info" />
                      : r.findingsInfo}
                  </TableCell>
                  <TableCell align="right">
                    {r.findingsWarn > 0
                      ? <Chip size="small" label={r.findingsWarn} color="warning" />
                      : r.findingsWarn}
                  </TableCell>
                  <TableCell align="right">
                    {r.findingsFail > 0
                      ? <Chip size="small" label={r.findingsFail} color="error" />
                      : r.findingsFail}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="View findings">
                      <IconButton size="small" onClick={() => setInspect(r)}>
                        <ViewIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <FindingsDialog run={inspect} open={!!inspect} onClose={() => setInspect(null)} />
    </Box>
  );
};

export default AdminAlcoaTab;
