import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Button, IconButton, Tooltip, Alert, Chip, Stack, Paper,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Accordion, AccordionSummary, AccordionDetails,
  FormControl, InputLabel, Select, MenuItem,
  Table, TableHead, TableBody, TableRow, TableCell,
} from '@mui/material';
import {
  CalendarMonth as CalendarIcon, Refresh as RefreshIcon,
  Check as ApproveIcon, Close as RejectIcon,
  ExpandMore as ExpandIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import {
  getExtensionApi, requestExtensionApi, decideExtensionApi,
  getExtensionHistoryApi,
} from '../../api/qmsCommonApi';
import { formatDate, formatDateTime } from '../../utils/helpers';
import { inWords } from '../../utils/helpers';

const REASON_CODES = [
  { code: 'REGULATORY',          label: 'Regulatory — authority response delayed' },
  { code: 'RESOURCE',            label: 'Resource — people / equipment constraint' },
  { code: 'SCOPE_CHANGE',        label: 'Scope change — additional work identified' },
  { code: 'INVESTIGATION_DEPTH', label: 'Investigation depth — root cause took longer' },
  { code: 'DEPENDENCY',          label: 'External dependency — vendor / lab / sister site' },
  { code: 'OTHER',               label: 'Other (please explain in justification)' },
];

const STATUS_COLORS = {
  PENDING:  'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

/**
 * TargetDateExtensionPanel — surfaces the extension state on a record and
 * lets the right actor request / decide an extension.
 *
 * Backend gates (TRACKQS ladder, Stage 15A Batch-4):
 *   - request: any authenticated user (typically the Initiator)
 *   - decide:  level 1 → HOD; levels 2 & 3 → Site Head.
 *              SUPER_ADMIN always bypasses. Cap per type:
 *              Deviation = 3 approved; everything else = 2.
 *
 * UX shows both buttons; backend enforces.
 */
const TIER_LABEL = {
  HOD:        'HOD',
  QA_HEAD:    'QA Head',
  SITE_HEAD:  'Site Head',
};
const TargetDateExtensionPanel = ({ commonSlug, recordId, currentTargetDate, parentRecord, canRequest = true }) => {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  // Request dialog
  const [reqOpen, setReqOpen]         = useState(false);
  const [reqDate, setReqDate]         = useState('');
  const [reqReason, setReqReason]     = useState('');
  const [reqCode, setReqCode]         = useState('OTHER');
  const [reqSaving, setReqSaving]     = useState(false);
  const [reqError, setReqError]       = useState(null);

  // History accordion
  const [history, setHistory] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  // Decide dialog
  const [decideOpen, setDecideOpen]   = useState(null); // 'approve' | 'reject' | null
  const [decideRemark, setDecideRemark] = useState('');
  const [decideSaving, setDecideSaving] = useState(false);
  const [decideError, setDecideError]   = useState(null);

  const fetch = useCallback(async () => {
    if (!commonSlug || !recordId) return;
    setLoading(true); setError(null);
    try {
      const { data: r } = await getExtensionApi(commonSlug, recordId);
      setData(r?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load extension state.');
    } finally {
      setLoading(false);
    }
  }, [commonSlug, recordId]);

  useEffect(() => { fetch(); }, [fetch]);

  // Request
  const handleRequest = async () => {
    setReqSaving(true); setReqError(null);
    try {
      await requestExtensionApi(commonSlug, recordId, {
        extensionDate: reqDate,
        reason: reqReason.trim(),
        reasonCode: reqCode,
      });
      setReqOpen(false); setReqDate(''); setReqReason(''); setReqCode('OTHER');
      setHistoryLoaded(false); // force history reload on next expand
      fetch();
    } catch (err) {
      setReqError(err.response?.data?.message || 'Failed to request extension.');
    } finally {
      setReqSaving(false);
    }
  };

  // Decide
  const handleDecide = async () => {
    setDecideSaving(true); setDecideError(null);
    try {
      await decideExtensionApi(commonSlug, recordId, {
        approve: decideOpen === 'approve',
        remark:  decideRemark.trim(),
      });
      setDecideOpen(null); setDecideRemark('');
      setHistoryLoaded(false);
      fetch();
    } catch (err) {
      setDecideError(err.response?.data?.message || 'Failed to record decision.');
    } finally {
      setDecideSaving(false);
    }
  };

  const status   = data?.status;
  const pending  = status === 'PENDING';
  const noActive = !status; // nothing requested

  // Min date for extension picker = tomorrow
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
        <Typography variant="caption" fontWeight={700} textTransform="uppercase"
                    letterSpacing={0.5} color="text.secondary" sx={{ flex: 1 }}>
          Target Date Extension
        </Typography>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetch}>
          <RefreshIcon fontSize="inherit" />
        </IconButton></Tooltip>
        {canRequest && (noActive || status === 'REJECTED' || status === 'APPROVED') && (
          <Button size="small" startIcon={<CalendarIcon />} onClick={() => {
            setReqDate(''); setReqReason(''); setReqError(null); setReqOpen(true);
          }}>
            Request extension
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

      {loading && !data ? (
        <Typography variant="body2" color="text.secondary">Loading…</Typography>
      ) : noActive ? (
        <Typography variant="body2" color="text.secondary">
          No extension has been requested.{' '}
          {currentTargetDate
            ? <>Current target: <strong>{formatDate(currentTargetDate)}</strong>.</>
            : null}
        </Typography>
      ) : (
        <Paper variant="outlined" sx={{
            p: 1.5, borderLeft: '4px solid',
            borderLeftColor: status === 'PENDING'  ? 'warning.main'
                           : status === 'APPROVED' ? 'success.main'
                           : 'error.main',
          }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Chip size="small" label={inWords(status)} color={STATUS_COLORS[status] || 'default'} />
            <Typography variant="body2">
              New target date: <strong>{formatDate(data.extensionDate)}</strong>
              {data.previousTargetDate && (
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                  (was {formatDate(data.previousTargetDate)})
                </Typography>
              )}
            </Typography>
            <Box sx={{ flex: 1 }} />
            {pending && data.canDecide && (
              <>
                <Tooltip title="Approve">
                  <IconButton size="small" color="success"
                              onClick={() => { setDecideOpen('approve'); setDecideRemark(''); setDecideError(null); }}>
                    <ApproveIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Reject">
                  <IconButton size="small" color="error"
                              onClick={() => { setDecideOpen('reject'); setDecideRemark(''); setDecideError(null); }}>
                    <RejectIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </>
            )}
          </Stack>

          {data.reason && (
            <Typography variant="body2" sx={{ mt: 1 }}>
              <strong>Reason:</strong> {data.reason}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
            Requested by <strong>#{data.requestedById}</strong>
            {data.requestedAt ? ` on ${formatDateTime(data.requestedAt)}` : ''}
            {data.decidedAt && (
              <> · decided by <strong>#{data.decidedById}</strong> on {formatDateTime(data.decidedAt)}</>
            )}
          </Typography>
          {data.decisionRemark && (
            <Typography variant="caption" color="text.secondary" display="block" fontStyle="italic">
              "{data.decisionRemark}"
            </Typography>
          )}
        </Paper>
      )}

      {/* Extension history — one row per request, newest first. Lazy-loaded
          when the accordion is expanded so we don't fire an extra GET on
          every record open. */}
      <Accordion
        sx={{ mt: 1.5, boxShadow: 'none', border: '1px solid', borderColor: 'divider' }}
        onChange={async (_, expanded) => {
          if (expanded && !historyLoaded) {
            try {
              const r = await getExtensionHistoryApi(commonSlug, recordId);
              setHistory(r.data?.data || []);
            } catch {
              setHistory([]);
            } finally {
              setHistoryLoaded(true);
            }
          }
        }}
      >
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <HistoryIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
          <Typography variant="body2">Extension history</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          {!historyLoaded ? (
            <Typography variant="body2" color="text.secondary">Loading…</Typography>
          ) : history.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No extensions on this record yet.
            </Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Level</TableCell>
                  <TableCell>When</TableCell>
                  <TableCell>Prev → New</TableCell>
                  <TableCell>Reason</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>
                      {/* Stage 15A (Batch-4) — surface the ladder: level +
                          the tier that had to approve it. Pre-V91 rows
                          have no level stamped so we fall back to a dash.
                          P1 · Batch-2 — add harmonised EXT-###### number. */}
                      <Stack spacing={0.3}>
                        {h.recordNumber && (
                          <Typography variant="caption"
                                      sx={{ fontFamily: 'monospace', fontSize: '0.7rem' }}
                                      color="text.secondary">
                            {h.recordNumber}
                          </Typography>
                        )}
                        {h.approvalLevel != null ? (
                          <>
                            <Chip size="small" variant="outlined"
                                  label={`#${h.approvalLevel}`} />
                            {h.requiredApproverTier && (
                              <Typography variant="caption" color="text.secondary">
                                {TIER_LABEL[h.requiredApproverTier] || h.requiredApproverTier}
                              </Typography>
                            )}
                          </>
                        ) : <Typography variant="caption">—</Typography>}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" display="block">
                        {formatDateTime(h.requestedAt)}
                      </Typography>
                      {h.decidedAt && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          decided {formatDateTime(h.decidedAt)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {h.previousTargetDate ? formatDate(h.previousTargetDate) : '—'}{' → '}
                      <strong>{formatDate(h.requestedDate)}</strong>
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={h.reasonCode} variant="outlined" />
                      <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                        {h.reasonText}
                      </Typography>
                      {h.decisionRemark && (
                        <Typography variant="caption" color="text.secondary"
                                    display="block" fontStyle="italic" sx={{ mt: 0.5 }}>
                          "{h.decisionRemark}"
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={inWords(h.status)} color={STATUS_COLORS[h.status] || 'default'} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AccordionDetails>
      </Accordion>

      {/* Request dialog */}
      <Dialog open={reqOpen} onClose={() => setReqOpen(false)} maxWidth="xs" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleRequest(); } }}>
        <DialogTitle>Request target-date extension</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {reqError && <Alert severity="error" sx={{ mb: 2 }}>{reqError}</Alert>}
          {/* P1 · Batch-1 — show the current TCD + a live diff against
              the proposed date so the requester sees the slip length. */}
          {currentTargetDate && (
            <Alert severity="info" sx={{ mb: 2 }}>
              <strong>Current target:</strong> {formatDate(currentTargetDate)}
              {reqDate && (() => {
                const curMs = new Date(currentTargetDate + 'T00:00:00').getTime();
                const newMs = new Date(reqDate          + 'T00:00:00').getTime();
                const days  = Math.round((newMs - curMs) / 86_400_000);
                if (Number.isNaN(days) || days === 0) return null;
                return (
                  <> · <strong>Proposed:</strong> {formatDate(reqDate)}{' '}
                    ({days > 0 ? `+${days}` : days} day{Math.abs(days) === 1 ? '' : 's'})
                  </>
                );
              })()}
            </Alert>
          )}
          <TextField label="New target date" type="date" required fullWidth sx={{ mb: 2 }}
                     value={reqDate}
                     onChange={(e) => setReqDate(e.target.value)}
                     InputLabelProps={{ shrink: true }}
                     helperText="DD/MM/YYYY — must be in the future"
                     inputProps={{ min: tomorrow, autoComplete: 'off' }} />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>Reason category</InputLabel>
            <Select value={reqCode} label="Reason category"
                    onChange={(e) => setReqCode(e.target.value)}>
              {REASON_CODES.map((r) => (
                <MenuItem key={r.code} value={r.code}>{r.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField label="Remark / Justification" multiline rows={3} required fullWidth
                     value={reqReason}
                     onChange={(e) => setReqReason(e.target.value)}
                     placeholder="Why is the original target no longer achievable?"
                     inputProps={{ autoComplete: 'off' }} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReqOpen(false)} disabled={reqSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  disabled={reqSaving || !reqDate || !reqReason.trim()}>
            {reqSaving ? 'Requesting…' : 'Request'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Decide dialog */}
      <Dialog open={!!decideOpen} onClose={() => setDecideOpen(null)} maxWidth="xs" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleDecide(); } }}>
        <DialogTitle>
          {decideOpen === 'approve' ? 'Approve extension' : 'Reject extension'}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {decideError && <Alert severity="error" sx={{ mb: 2 }}>{decideError}</Alert>}
          {/* P1 · Batch-3 — parent record summary so the approver can
              decide without leaving the dialog (previously they had to
              open the record in another tab to see what they were
              extending). */}
          {parentRecord?.recordNumber && (
            <Paper variant="outlined" sx={{ p: 1, mb: 1.5, bgcolor: 'grey.50' }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Chip size="small" label={parentRecord.recordNumber}
                      sx={{ fontFamily: 'monospace' }} />
                {parentRecord.status && <Chip size="small" variant="outlined"
                      label={inWords(parentRecord.status)} />}
                {parentRecord.priority && <Chip size="small" variant="outlined"
                      label={parentRecord.priority} />}
              </Stack>
              {parentRecord.title && (
                <Typography variant="body2" sx={{ mt: 0.5 }}>{parentRecord.title}</Typography>
              )}
              {parentRecord.raisedByName && (
                <Typography variant="caption" color="text.secondary">
                  Raised by {parentRecord.raisedByName}
                </Typography>
              )}
            </Paper>
          )}
          {/* P1 · Batch-1 — approver sees the pair side by side. */}
          {data?.extensionDate && (
            <Alert severity={decideOpen === 'approve' ? 'success' : 'warning'} sx={{ mb: 2 }}>
              <strong>Current:</strong>{' '}
              {data.previousTargetDate ? formatDate(data.previousTargetDate) : '—'}
              {' → '}
              <strong>Proposed:</strong> {formatDate(data.extensionDate)}
              {data.reason && (
                <> · <em>{data.reasonCode}</em> — {data.reason}</>
              )}
            </Alert>
          )}
          <TextField label="Remark / Justification" required multiline rows={3} fullWidth
                     value={decideRemark}
                     onChange={(e) => setDecideRemark(e.target.value)}
                     placeholder="Recorded on the audit trail."
                     inputProps={{ autoComplete: 'off' }} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDecideOpen(null)} disabled={decideSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  color={decideOpen === 'approve' ? 'success' : 'error'}
                  disabled={decideSaving || !decideRemark.trim()}>
            {decideSaving ? 'Saving…' : decideOpen === 'approve' ? 'Approve' : 'Reject'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TargetDateExtensionPanel;
