import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Button, Chip, TextField, InputAdornment,
  IconButton, Tooltip, Grid, Card, Typography,
  Dialog, DialogTitle, DialogContent, DialogActions, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, TablePagination, Avatar, Stack, Collapse, CircularProgress, Skeleton,
  Alert, Snackbar, FormControlLabel, Switch,
} from '@mui/material';
import {
  Add            as AddIcon,
  Search         as SearchIcon,
  Refresh        as RefreshIcon,
  Download       as DownloadIcon,
  Login          as LoginIcon,
  Logout         as LogoutIcon,
  Edit           as EditIcon,
  Block          as DisableIcon,
  CheckCircleOutline as EnableIcon,
  Visibility     as ViewIcon,
  CloudUpload    as UploadIcon,
  KeyboardArrowDown as ExpandMoreIcon,
  KeyboardArrowUp   as ExpandLessIcon,
  CompareArrows  as CompareIcon,
  PlayArrow      as StartIcon,
  CheckCircle    as CompleteIcon,
  Checklist      as ChecklistIcon,
  PictureAsPdf   as PdfIcon,
  Cancel         as CancelIcon,
  Warning        as OverdueIcon,
  FactCheckOutlined as FindingsIcon,
} from '@mui/icons-material';
import PageHeader  from '../../components/PageHeader';
import ErrorAlert  from '../../components/ErrorAlert';
import SafeHtml    from '../../components/SafeHtml';
import { formatDate, formatUserAgent } from '../../utils/helpers';
import { ROUTES }  from '../../utils/constants';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { Segmented, UI } from '../../components/ui';
import {
  AuditProgramme, TrailSummary, TypeChip, AuditStatusChip, AUDIT_TYPE_META,
} from './AuditViews';
import { downloadBlob } from '../../api/qmsReportsApi';
import FindingsDialog from './FindingsDialog';
import AuditWorkDialog from './AuditWorkDialog';
import TrailReviews, { SignReviewDialog } from './TrailReviews';
import {
  searchAuditLogsApi, exportAuditCsvApi,
  getAuditStatsApi,
  getQmsAuditsApi, getAuditReportApi,
  createQmsAuditApi,
  updateQmsAuditApi,
  startQmsAuditApi,
  completeQmsAuditApi,
  cancelQmsAuditApi,
  disableQmsAuditApi, enableQmsAuditApi,
} from '../../api/auditApi';

// ── Constants ──────────────────────────────────────────────────────────────
// Must match the backend AuditType enum (INTERNAL, EXTERNAL, SUPPLIER,
// REGULATORY). "VENDOR" was offered before but the server rejected it;
// suppliers are labelled "Supplier" in AUDIT_TYPE_META.
const AUDIT_TYPES = ['INTERNAL', 'EXTERNAL', 'SUPPLIER', 'REGULATORY'];

const AUDIT_STATUS_META = {
  PLANNED:     { label: 'Planned',     color: 'default'  },
  IN_PROGRESS: { label: 'In Progress', color: 'info'     },
  COMPLETED:   { label: 'Completed',   color: 'success'  },
  CANCELLED:   { label: 'Cancelled',   color: 'error'    },
};

const KNOWN_MODULES = [
  { value: 'ALL',              label: 'All Modules'              },
  { value: 'AUTH',             label: 'AUTH — Login / Logout'    },
  { value: 'USER',             label: 'USER — Users'             },
  { value: 'ROLE',             label: 'ROLE — Roles'             },
  { value: 'PERMISSION',       label: 'PERMISSION'               },
  { value: 'CAPA',             label: 'CAPA'                     },
  { value: 'DEVIATION',        label: 'DEVIATION'                },
  { value: 'INCIDENT',         label: 'INCIDENT'                 },
  { value: 'CHANGE_CONTROL',   label: 'CHANGE_CONTROL'           },
  { value: 'MARKET_COMPLAINT', label: 'MARKET_COMPLAINT'         },
  { value: 'DOCUMENT',         label: 'DOCUMENT — DMS'           },
  { value: 'COURSE',           label: 'COURSE'                   },
  { value: 'TRAINING',         label: 'TRAINING — LMS'           },
  { value: 'REPORT',           label: 'REPORT'                   },
  { value: 'PASSWORD_POLICY',  label: 'PASSWORD_POLICY'          },
  { value: 'SYSTEM',           label: 'SYSTEM'                   },
];

const KNOWN_ACTIONS = [
  'ALL', 'LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE',
  'VIEW', 'UPLOAD', 'DOWNLOAD', 'APPROVE', 'REJECT', 'SYSTEM_EVENT',
];

// ── Helpers ────────────────────────────────────────────────────────────────
const ACTION_ICON = {
  LOGIN: <LoginIcon fontSize="small" />,
  LOGOUT: <LogoutIcon fontSize="small" />,
  VIEW: <ViewIcon fontSize="small" />,
  READ: <ViewIcon fontSize="small" />,
  CREATE: <AddIcon fontSize="small" />,
  UPDATE: <EditIcon fontSize="small" />,
  UPLOAD: <UploadIcon fontSize="small" />,
  DELETE: <DisableIcon fontSize="small" />,
  DOWNLOAD: <DownloadIcon fontSize="small" />,
};

const ACTION_COLOR = {
  info: '#1565C0', success: '#2E7D32', warning: '#E65100', error: '#C62828',
};

const severityFromLog = (action, outcome) => {
  if (outcome === 'FAILURE') return 'error';
  if (['CREATE', 'UPLOAD', 'ENROLL'].includes(action)) return 'success';
  if (['UPDATE', 'APPROVE', 'REJECT'].includes(action)) return 'warning';
  if (['DELETE'].includes(action)) return 'error';
  return 'info';
};

const normTrailRow = (r) => ({
  id: r.id,
  timestamp: r.timestamp,
  name: r.userFullName || r.username || 'System',
  username: r.username || '—',
  role: r.userRole || r.role || '—',
  action: r.action || '-',
  module: r.module || r.entityType || '-',
  description: r.description || '-',
  signatureReason: r.signatureReason || null,
  signatureMeaning: r.signatureMeaning || null,
  ipAddress: r.ipAddress || '-',
  sessionId: r.sessionId || '-',
  userAgent: r.userAgent || '-',
  requestUri: r.requestUri || '-',
  durationMs: r.durationMs,
  outcome: r.outcome,
  errorMessage: r.errorMessage,
  rawOldValue: r.oldValue || null,
  rawNewValue: r.newValue || null,
  severity: severityFromLog(r.action, r.outcome),
  support: !!r.vendor,
});

// ── Diff Viewer ────────────────────────────────────────────────────────────
const SKIP_FIELDS = new Set(['passwordChangedAt', 'updatedAt', 'createdAt']);

const truncate = (str, max = 120) =>
  str && str.length > max ? str.slice(0, max) + '…' : str;

const valToStr = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const DiffViewer = ({ oldValue, newValue, requestUri, durationMs, outcome, errorMessage }) => {
  let oldObj = null;
  let newObj = null;
  try { if (oldValue) oldObj = JSON.parse(oldValue); } catch (_) {}
  try { if (newValue) newObj = JSON.parse(newValue); } catch (_) {}

  const hasData = oldObj || newObj;
  const diffs = [];
  if (hasData) {
    const allKeys = new Set([...Object.keys(oldObj || {}), ...Object.keys(newObj || {})]);
    for (const key of allKeys) {
      if (SKIP_FIELDS.has(key)) continue;
      const oldStr = valToStr(oldObj?.[key]);
      const newStr = valToStr(newObj?.[key]);
      if (oldStr !== newStr) {
        const status = !oldObj ? 'added' : !newObj ? 'removed' : 'changed';
        diffs.push({ key, oldStr, newStr, status });
      }
    }
  }

  const STATUS_BG    = { changed: '#FFF8E1', added: '#E8F5E9', removed: '#FFEBEE' };
  const STATUS_LABEL = { changed: 'CHANGED', added: 'ADDED', removed: 'REMOVED' };
  const STATUS_COLOR_MAP = { changed: 'warning', added: 'success', removed: 'error' };

  return (
    <Box sx={{ p: 2, bgcolor: 'grey.50', borderTop: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" spacing={2} sx={{ mb: 2, flexWrap: 'wrap' }}>
        {requestUri && requestUri !== '-' && (
          <Box>
            <Typography variant="caption" color="text.secondary">Request URI</Typography>
            <Typography variant="body2" fontFamily="monospace" fontWeight={500}>{requestUri}</Typography>
          </Box>
        )}
        {durationMs != null && (
          <Box>
            <Typography variant="caption" color="text.secondary">Duration</Typography>
            <Typography variant="body2" fontWeight={500}>{durationMs} ms</Typography>
          </Box>
        )}
        {outcome && (
          <Box>
            <Typography variant="caption" color="text.secondary">Outcome</Typography>
            <Box><Chip label={outcome} size="small" color={outcome === 'SUCCESS' ? 'success' : 'error'} /></Box>
          </Box>
        )}
        {errorMessage && (
          <Box>
            <Typography variant="caption" color="text.secondary">Error</Typography>
            <Typography variant="body2" color="error.main" fontFamily="monospace">{errorMessage}</Typography>
          </Box>
        )}
      </Stack>

      {hasData && (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <CompareIcon fontSize="small" color="action" />
            <Typography variant="subtitle2" fontWeight={700}>
              {diffs.length > 0 ? `${diffs.length} field${diffs.length > 1 ? 's' : ''} changed` : 'No field changes detected'}
            </Typography>
          </Box>
          {diffs.length > 0 && (
            <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1.5 }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.100' }}>
                    <TableCell sx={{ fontWeight: 700, width: 160 }}>Field</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: 'error.dark', width: '40%' }}>Before</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: 'success.dark', width: '40%' }}>After</TableCell>
                    <TableCell sx={{ fontWeight: 700, width: 90 }}>Change</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {diffs.map(({ key, oldStr, newStr, status }) => (
                    <TableRow key={key} sx={{ bgcolor: STATUS_BG[status] }}>
                      <TableCell>
                        <Typography variant="caption" fontFamily="monospace" fontWeight={700}>{key}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" fontFamily="monospace"
                          sx={{ color: 'error.dark', wordBreak: 'break-all', display: 'block' }}>
                          {truncate(oldStr) || <span style={{ color: '#999' }}>—</span>}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" fontFamily="monospace"
                          sx={{ color: 'success.dark', wordBreak: 'break-all', display: 'block' }}>
                          {truncate(newStr) || <span style={{ color: '#999' }}>—</span>}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={STATUS_LABEL[status]} size="small"
                          color={STATUS_COLOR_MAP[status]} sx={{ fontSize: 9, height: 18 }} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}
      {!hasData && !errorMessage && (
        <Typography variant="caption" color="text.secondary">No change data recorded for this event.</Typography>
      )}
    </Box>
  );
};

// ── Schedule / Edit Audit Dialog ───────────────────────────────────────────
const EMPTY_FORM = {
  title: '', auditType: 'INTERNAL', scope: '',
  leadAuditorName: '', leadAuditorId: '', scheduledDate: '', objectives: '',
};

const AuditDialog = ({ open, onClose, onSaved, editAudit }) => {
  const [form,   setForm]   = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState(null);

  const isEdit = !!editAudit;

  useEffect(() => {
    if (open) {
      setErrors({});
      setError(null);
      setForm(
        isEdit
          ? {
              title:           editAudit.title              || '',
              auditType:       editAudit.auditType           || 'INTERNAL',
              scope:           editAudit.scope               || '',
              leadAuditorName: editAudit.leadAuditorName     || '',
              leadAuditorId:   editAudit.leadAuditorId != null ? String(editAudit.leadAuditorId) : '',
              scheduledDate:   editAudit.scheduledDate       || '',
              objectives:      editAudit.objectives          || '',
            }
          : EMPTY_FORM
      );
    }
  }, [open, isEdit, editAudit]);

  const validate = () => {
    const e = {};
    ['title', 'auditType', 'scope', 'leadAuditorName', 'scheduledDate'].forEach((k) => {
      if (!form[k]) e[k] = 'Required';
    });
    return e;
  };

  const handleSave = async () => {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title:           form.title.trim(),
        auditType:       form.auditType,
        scope:           form.scope.trim(),
        leadAuditorName: form.leadAuditorName.trim(),
        leadAuditorId:   form.leadAuditorId ? Number(form.leadAuditorId) : undefined,
        scheduledDate:   form.scheduledDate,
        objectives:      form.objectives.trim() || undefined,
      };
      if (isEdit) {
        await updateQmsAuditApi(editAudit.id, payload);
      } else {
        await createQmsAuditApi(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {isEdit ? 'Edit Audit' : 'Schedule New Audit'}
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid item xs={12}>
            <TextField label="Audit Title" required fullWidth size="small"
              value={form.title} onChange={set('title')}
              error={!!errors.title} helperText={errors.title} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Audit Type" select required fullWidth size="small"
              value={form.auditType} onChange={set('auditType')}
              error={!!errors.auditType} helperText={errors.auditType}>
              {AUDIT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{AUDIT_TYPE_META[t].label}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={6}>
            <TextField label="Scheduled Date" type="date" required fullWidth size="small"
              InputLabelProps={{ shrink: true }}
              value={form.scheduledDate} onChange={set('scheduledDate')}
              error={!!errors.scheduledDate} helperText={errors.scheduledDate} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Scope / Area" required fullWidth size="small"
              value={form.scope} onChange={set('scope')}
              error={!!errors.scope} helperText={errors.scope} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Lead Auditor Name" required fullWidth size="small"
              value={form.leadAuditorName} onChange={set('leadAuditorName')}
              error={!!errors.leadAuditorName} helperText={errors.leadAuditorName} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Lead Auditor ID (optional)" fullWidth size="small"
              type="number" inputProps={{ min: 1 }}
              value={form.leadAuditorId} onChange={set('leadAuditorId')}
              helperText="User ID of the auditor" />
          </Grid>
          <Grid item xs={6} /> {/* spacer */}
          <Grid item xs={12}>
            <TextField label="Objectives / Notes (optional)" fullWidth size="small"
              multiline rows={3}
              value={form.objectives} onChange={set('objectives')} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}
          startIcon={saving ? <CircularProgress size={16} /> : null}>
          {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Schedule Audit'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Complete Audit Dialog (captures findings + observations) ───────────────
const CompleteDialog = ({ open, onClose, onConfirm, audit, busy }) => {
  const [findings,     setFindings]     = useState('');
  const [observations, setObservations] = useState('');

  useEffect(() => {
    if (open) {
      setFindings(audit?.findings != null ? String(audit.findings) : '');
      setObservations(audit?.observations != null ? String(audit.observations) : '');
    }
  }, [open, audit]);

  const handleConfirm = () => {
    onConfirm({
      findings:     findings     !== '' ? Number(findings)     : undefined,
      observations: observations !== '' ? Number(observations) : undefined,
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Complete Audit</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Findings recorded one by one are counted for you. Enter the number of observations before closing this audit.
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={6}>
            <TextField label="Findings" fullWidth size="small" type="number"
              inputProps={{ min: 0 }}
              value={findings} onChange={(e) => setFindings(e.target.value)} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Observations" fullWidth size="small" type="number"
              inputProps={{ min: 0 }}
              value={observations} onChange={(e) => setObservations(e.target.value)} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" color="success" onClick={handleConfirm} disabled={busy}
          startIcon={busy ? <CircularProgress size={16} /> : <CompleteIcon />}>
          {busy ? 'Completing…' : 'Mark Complete'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Main Page ──────────────────────────────────────────────────────────────
const AuditPage = () => {
  // View lives in the URL so the Reports page can link straight to the trail.
  const [params, setParams] = useSearchParams();
  // The audit programme belongs to quality management; the trail is always there.
  const { hasRole, isSuperAdmin, hasPermission, hasProduct, hasArea } = useAuth();
  const programme = hasProduct('QMS');
  const VIEWS = [null, 'trail', 'reviews'];
  const tab = Math.max(programme ? 0 : 1, VIEWS.indexOf(params.get('view')));
  const setTab = (v) => setParams(v ? { view: VIEWS[v] } : {}, { replace: true });
  // Scheduling / editing / cancelling is QA's job; auditors may start and
  // complete. Mirrors AuditScheduleController. Others get a read-only view.
  const canSchedule = isSuperAdmin || hasRole('QA_HEAD') || hasRole('QA_MANAGER');
  const canRun = canSchedule || hasRole('AUDITOR');
  const [allAudits, setAllAudits] = useState(null);   // null until the first load answers

  // ── Audit Schedule state ────────────────────────────────────────────────
  const [auditRows,    setAuditRows]    = useState([]);
  const [auditTotal,   setAuditTotal]   = useState(0);
  const [auditPage,    setAuditPage]    = useState(0);
  const [auditRpp,     setAuditRpp]     = useState(15);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError,   setAuditError]   = useState(null);
  const [auditSearch,  setAuditSearch]  = useState('');
  const [statusFilter,   setStatusFilter]   = useState('');
  const [typeFilter,     setTypeFilter]     = useState('');
  const [dateFrom,       setDateFrom]       = useState('');
  const [dateTo,         setDateTo]         = useState('');
  const [actionBusy,     setActionBusy]     = useState({});
  const [dialogOpen,     setDialogOpen]     = useState(false);
  const [editAudit,      setEditAudit]      = useState(null);
  const [workOf,         setWorkOf]         = useState(null);   // audit whose checklist is open
  const [completeOpen,   setCompleteOpen]   = useState(false);
  const [completeTarget, setCompleteTarget] = useState(null);
  const [findingsOf, setFindingsOf] = useState(null);   // the audit whose findings are open
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });
  const [includeDisabled, setIncludeDisabled] = useState(false);

  // ── Activity Trail state ────────────────────────────────────────────────
  const [trailRows,     setTrailRows]     = useState([]);
  const [totalTrail,    setTotalTrail]    = useState(0);
  const [trailLoading,  setTrailLoading]  = useState(true);
  const [trailError,    setTrailError]    = useState(null);
  const [trailSearch,   setTrailSearch]   = useState('');
  const [moduleFilter,  setModuleFilter]  = useState('ALL');
  const [actionFilter,  setActionFilter]  = useState('ALL');
  const [whoFilter,     setWhoFilter]     = useState(params.get('by') === 'support' ? 'SUPPORT' : 'ALL');
  const [trailFrom,     setTrailFrom]     = useState('');
  const [trailTo,       setTrailTo]       = useState('');
  const [signOpen,      setSignOpen]      = useState(false);
  const [trailPage,     setTrailPage]     = useState(0);
  const [trailRpp,      setTrailRpp]      = useState(15);
  const [stats,         setStats]         = useState(null);
  const [expandedRows,  setExpandedRows]  = useState(new Set());

  const showToast = (message, severity = 'success') =>
    setToast({ open: true, message, severity });

  const setBusy = (id, busy) =>
    setActionBusy((prev) => ({ ...prev, [id]: busy }));

  // ── Fetch audit schedule ────────────────────────────────────────────────
  const fetchAudits = useCallback(async (pg = auditPage, rpp = auditRpp) => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const params = {
        page: pg,
        size: rpp,
        ...(auditSearch  && { search:    auditSearch }),
        ...(statusFilter && { status:    statusFilter }),
        ...(typeFilter   && { type:      typeFilter }),
        ...(dateFrom     && { from:      dateFrom }),
        ...(dateTo       && { to:        dateTo }),
      };
      const res = await getQmsAuditsApi(params);
      const payload = res.data?.data;
      const items   = payload?.content ?? (Array.isArray(payload) ? payload : []);
      setAuditRows(includeDisabled ? items : items.filter((a) => !a.disabled));
      setAuditTotal(payload?.totalElements ?? items.length);
    } catch (err) {
      setAuditError(err.response?.data?.message || 'Failed to load audits.');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditRpp, auditSearch, statusFilter, typeFilter, dateFrom, dateTo, includeDisabled]);

  const fetchAllAudits = useCallback(() => {
    getQmsAuditsApi({ page: 0, size: 500 })
      .then((res) => setAllAudits(res.data?.data?.content || []))
      .catch(() => setAllAudits([]));
  }, []);
  useEffect(() => { if (programme) fetchAllAudits(); }, [fetchAllAudits, programme]);

  // The filters of the trail: for the list, its export and the sign-off alike
  const trailFilters = {
    ...(trailSearch            && { username: trailSearch }),
    ...(moduleFilter !== 'ALL' && { module:   moduleFilter }),
    ...(actionFilter !== 'ALL' && { action:   actionFilter }),
  };
  const trailQuery = JSON.stringify({ ...trailFilters, ...(whoFilter !== 'ALL' && { vendor: whoFilter === 'SUPPORT' }), ...(trailFrom && { from: `${trailFrom}T00:00:00` }), ...(trailTo && { to: `${trailTo}T23:59:59.999` }) });
  const todayStr = new Date().toLocaleDateString('en-CA');

  // ── Fetch activity trail ────────────────────────────────────────────────
  const fetchTrail = useCallback(async () => {
    setTrailLoading(true);
    setTrailError(null);
    setExpandedRows(new Set());
    try {
      const params = {
        page:       trailPage,
        size:       trailRpp,
        ...JSON.parse(trailQuery),
      };
      const { data } = await searchAuditLogsApi(params);
      const payload = data?.data;
      const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
      setTrailRows(items.map(normTrailRow));
      setTotalTrail(payload?.totalElements ?? items.length);
    } catch (err) {
      setTrailError(err.response?.data?.message || 'Failed to load audit trail.');
    } finally {
      setTrailLoading(false);
    }
  }, [trailQuery, trailPage, trailRpp]);

  useEffect(() => {
    if (tab === 0) fetchAudits(auditPage, auditRpp);
  }, [tab, auditPage, auditRpp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset to page 0 when filters change
  useEffect(() => {
    if (!programme) return;
    setAuditPage(0);
    fetchAudits(0, auditRpp);
  }, [auditSearch, statusFilter, typeFilter, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab === 1) fetchTrail();
  }, [tab, fetchTrail]);

  useEffect(() => {
    getAuditStatsApi().then(({ data }) => setStats(data?.data || false)).catch(() => setStats(false));   // false = no stats (null = still loading)
  }, []);

  const toggleExpand = (id) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── Audit lifecycle actions ─────────────────────────────────────────────
  const handleStart = async (audit) => {
    setBusy(audit.id, true);
    try {
      await startQmsAuditApi(audit.id);
      showToast('Audit started — now In Progress.');
      fetchAudits(auditPage, auditRpp); fetchAllAudits();
    } catch (err) {
      showToast(err.response?.data?.message || 'Start failed.', 'error');
    } finally { setBusy(audit.id, false); }
  };

  const printReport = (a) => getAuditReportApi(a.id).then((res) => downloadBlob(res, `${a.recordNumber || 'audit'}.pdf`))
    .catch(() => showToast('The report could not be made.', 'error'));

  const openComplete = (audit) => { setCompleteTarget(audit); setCompleteOpen(true); };

  const handleComplete = async ({ findings, observations }) => {
    if (!completeTarget) return;
    const id = completeTarget.id;
    setBusy(id, true);
    try {
      const params = {};
      if (findings     != null) params.findings     = findings;
      if (observations != null) params.observations = observations;
      await completeQmsAuditApi(id, params);
      showToast('Audit marked as Completed.');
      setCompleteOpen(false);
      setCompleteTarget(null);
      fetchAudits(auditPage, auditRpp); fetchAllAudits(); fetchAllAudits();
    } catch (err) {
      showToast(err.response?.data?.message || 'Complete failed.', 'error');
    } finally { setBusy(id, false); }
  };

  const handleCancel = async (audit) => {
    if (!window.confirm(`Cancel audit "${audit.title}"?`)) return;
    setBusy(audit.id, true);
    try {
      await cancelQmsAuditApi(audit.id);
      showToast('Audit cancelled.', 'warning');
      fetchAudits(auditPage, auditRpp); fetchAllAudits();
    } catch (err) {
      showToast(err.response?.data?.message || 'Cancel failed.', 'error');
    } finally { setBusy(audit.id, false); }
  };

  // Audits are never deleted: they are disabled and can be enabled again.
  const handleToggle = async (audit) => {
    const turnOff = !audit.disabled;
    if (turnOff && !window.confirm(`Disable audit "${audit.title}"? It is kept and can be enabled again.`)) return;
    setBusy(audit.id, true);
    try {
      await (turnOff ? disableQmsAuditApi(audit.id) : enableQmsAuditApi(audit.id));
      showToast(turnOff ? 'Audit disabled.' : 'Audit enabled.');
      fetchAudits(auditPage, auditRpp); fetchAllAudits();
    } catch (err) {
      showToast(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.'), 'error');
    } finally { setBusy(audit.id, false); }
  };

  const openEdit = (audit) => { setEditAudit(audit); setDialogOpen(true); };

  const onSaved = () => {
    showToast(editAudit ? 'Audit updated.' : 'Audit scheduled successfully.');
    fetchAudits(0, auditRpp); fetchAllAudits();
    setAuditPage(0);
  };

  const formatTimestamp = (iso) => {
    if (!iso) return '-';
    // The server sends the offset. Without one (older servers) the time is UTC:
    // append Z so JavaScript parses it as UTC instead of treating it as local time.
    const utc = /Z$|[+-]\d{2}:\d{2}$/.test(iso.trim()) ? iso.trim() : iso.trim() + 'Z';
    return new Date(utc).toLocaleString('en-US', {
      year:   'numeric',
      month:  'short',
      day:    '2-digit',
      hour:   '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  // 2026-09-21 — Session column hidden from the UI (kept in the API
  // response for compliance / detail view). #, Timestamp, User, Role,
  // Action, Module, Description, IP, Browser, and the expand-toggle
  // column = 10 columns.
  const TRAIL_COL_SPAN = 10;

  return (
    <Box>
      <PageHeader
        title={programme ? 'Audits' : 'Audit trail'}
        subtitle={tab === 0
          ? 'The site audit programme: internal, supplier, customer and regulatory audits.'
          : tab === 1 ? 'Who did what in the system, when, and what changed (21 CFR Part 11 audit trail).'
          : 'Who reviewed the activity trail, for which period, and with what result.'}
        breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: programme ? 'Audits' : 'Audit trail' }]}
        action={
          tab === 0 && canSchedule && (
            <Button variant="contained" startIcon={<AddIcon />}
              onClick={() => { setEditAudit(null); setDialogOpen(true); }}>
              Schedule audit
            </Button>
          )
        }
      />

      <Box sx={{ mb: 2.5 }}>
        <Segmented ariaLabel="Audit view" value={tab}
                   onChange={(v) => { setTab(v); setAuditSearch(''); setTrailSearch(''); setAuditPage(0); setTrailPage(0); }}
                   options={[
                     ...(programme ? [{ value: 0, label: 'Audit programme', count: (allAudits || []).filter((x) => x.status === 'PLANNED' && x.overdue).length || undefined, tone: 'alert' }] : []),
                     { value: 1, label: 'Activity trail' },
                     { value: 2, label: 'Trail reviews' },
                   ]} />
      </Box>

      {tab === 0 && (
        <AuditProgramme audits={allAudits}
                        onFilter={(st) => { setStatusFilter(st); document.getElementById('audit-table')?.scrollIntoView({ behavior: 'smooth' }); }}
                        onOpen={canSchedule ? (a) => openEdit(a) : undefined} />
      )}
      {tab === 1 && <TrailSummary stats={stats} />}
      {tab === 2 && <TrailReviews />}

      {/* ════════════════════════════════════════════════════════════════════
          TAB 0: AUDIT SCHEDULE
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 0 && (
        <>
          <Card id="audit-table" sx={{ overflow: 'hidden', scrollMarginTop: 80 }}>
          <Typography variant="h6" sx={{ px: 2.5, pt: 2 }}>All audits</Typography>
          {/* Filter bar */}
          <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pt: 1.5, pb: 1.5, flexWrap: 'wrap', alignItems: 'center',
                                                             borderBottom: '1px solid', borderColor: UI.hairline }}>
            <TextField
              placeholder="Search audits…"
              size="small" value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              sx={{ width: 240 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            />
            <TextField
              label="Status" select size="small" sx={{ minWidth: 130 }}
              value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
            >
              <MenuItem value="">All statuses</MenuItem>
              {Object.entries(AUDIT_STATUS_META).map(([v, m]) => (
                <MenuItem key={v} value={v}>{m.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Type" select size="small" sx={{ minWidth: 130 }}
              value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
            >
              <MenuItem value="">All types</MenuItem>
              {AUDIT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{AUDIT_TYPE_META[t].label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="From" type="date" size="small"
              InputLabelProps={{ shrink: true }} sx={{ width: 150 }}
              value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
            />
            <TextField
              label="To" type="date" size="small"
              InputLabelProps={{ shrink: true }} sx={{ width: 150 }}
              value={dateTo} onChange={(e) => setDateTo(e.target.value)}
            />
            <Tooltip title="Refresh">
              <IconButton onClick={() => fetchAudits(auditPage, auditRpp)} disabled={auditLoading}>
                {auditLoading ? <CircularProgress size={20} /> : <RefreshIcon />}
              </IconButton>
            </Tooltip>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={includeDisabled}
                  onChange={(e) => { setIncludeDisabled(e.target.checked); setAuditPage(0); }}
                />
              }
              label={<Typography variant="body2" color="text.secondary">Show disabled</Typography>}
            />
            <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto !important' }}>
              {auditTotal} audit{auditTotal !== 1 ? 's' : ''}
            </Typography>
          </Stack>

          {auditError && (
            <Alert severity="error" sx={{ m: 2 }} onClose={() => setAuditError(null)}>
              {auditError}
            </Alert>
          )}

          <Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {['Audit #', 'Title', 'Type', 'Scope', 'Lead auditor', 'Scheduled', 'Completed', 'Findings', 'Obs.', 'Status', ''].map((h) => (
                      <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auditLoading
                    ? Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i}>
                          {Array.from({ length: 11 }).map((__, j) => (
                            <TableCell key={j}><Box sx={{ height: 14, bgcolor: 'grey.100', borderRadius: 0.5 }} /></TableCell>
                          ))}
                        </TableRow>
                      ))
                    : auditRows.length === 0
                    ? (
                        <TableRow>
                          <TableCell colSpan={11} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                            {statusFilter || typeFilter || auditSearch || dateFrom || dateTo
                              ? 'No audits match these filters.'
                              : canSchedule ? 'No audits yet. Use “Schedule audit” to plan the first one.' : 'No audits scheduled yet.'}
                          </TableCell>
                        </TableRow>
                      )
                    : auditRows.map((row) => {
                        const busy   = !!actionBusy[row.id];
                        const canStart    = canRun && row.status === 'PLANNED';
                        const canComplete = canRun && ['PLANNED', 'IN_PROGRESS'].includes(row.status);
                        const canCancel   = canSchedule && ['PLANNED', 'IN_PROGRESS'].includes(row.status);
                        return (
                          <TableRow key={row.id} hover sx={{ opacity: row.disabled ? 0.55 : 1,
                                                             boxShadow: !row.disabled && row.overdue ? `inset 3px 0 0 ${UI.critical}` : 'none' }}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={700} color="primary.main" noWrap sx={{ fontFamily: 'monospace', fontSize: 12.5 }}>
                                {row.recordNumber || `#${row.id}`}
                              </Typography>
                            </TableCell>
                            <TableCell sx={{ maxWidth: 260 }}>
                              <Typography variant="body2" fontWeight={600} noWrap component="div" title={row.title} sx={{ maxWidth: 260 }}>{row.title}</Typography>
                              {row.disabled && (
                                <Chip label="Disabled" size="small" color="default" variant="outlined"
                                  sx={{ fontSize: '0.6rem', height: 16, mt: 0.25 }} />
                              )}
                              {!row.disabled && row.overdue && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                                  <OverdueIcon sx={{ fontSize: 12, color: 'error.main' }} />
                                  <Typography variant="caption" color="error.main">Late to start</Typography>
                                </Box>
                              )}
                            </TableCell>
                            <TableCell>
                              <TypeChip type={row.auditType} />
                            </TableCell>
                            <TableCell sx={{ maxWidth: 180 }}>
                              <Typography variant="body2" noWrap component="div" title={row.scope} sx={{ maxWidth: 180 }}>{row.scope}</Typography>
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Typography variant="body2">{row.leadAuditorName || '—'}</Typography>
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Typography variant="body2">{formatDate(row.scheduledDate)}</Typography>
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              {row.completedDate
                                ? <Typography variant="body2">{formatDate(row.completedDate)}</Typography>
                                : <Typography variant="body2" color="text.disabled">—</Typography>}
                            </TableCell>
                            <TableCell align="center">
                              {row.status === 'COMPLETED' || Number(row.findings) > 0
                                ? <Typography variant="body2" fontWeight={700} sx={{ color: Number(row.findings) > 0 ? UI.warning : 'text.secondary' }}>{row.findings ?? 0}</Typography>
                                : <Typography variant="body2" color="text.disabled">—</Typography>}
                            </TableCell>
                            <TableCell align="center">
                              {row.status === 'COMPLETED'
                                ? <Typography variant="body2" color="text.secondary">{row.observations ?? 0}</Typography>
                                : <Typography variant="body2" color="text.disabled">—</Typography>}
                            </TableCell>
                            <TableCell>
                              <AuditStatusChip status={row.status} />
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              <Box sx={{ display: 'flex', gap: 0.25 }}>
                                {/* Edit */}
                                {canCancel && (
                                  <Tooltip title="Edit">
                                    <IconButton size="small" disabled={busy} onClick={() => openEdit(row)}>
                                      <EditIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {row.status !== 'CANCELLED' && !row.disabled && (
                                  <Tooltip title="Findings">
                                    <IconButton size="small" color="primary" aria-label={`Findings of ${row.title}`} onClick={() => setFindingsOf(row)}>
                                      <FindingsIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {!row.disabled && (
                                  <Tooltip title="Checklist and files">
                                    <IconButton size="small" color="primary" aria-label={`Checklist and files of ${row.title}`} onClick={() => setWorkOf(row)}>
                                      <ChecklistIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                <Tooltip title="Audit report (PDF)">
                                  <IconButton size="small" aria-label={`Report of ${row.title}`} onClick={() => printReport(row)}><PdfIcon fontSize="small" /></IconButton>
                                </Tooltip>
                                {/* Start */}
                                {canStart && (
                                  <Tooltip title="Start Audit">
                                    <IconButton size="small" color="info" disabled={busy}
                                      onClick={() => handleStart(row)}>
                                      {busy ? <CircularProgress size={14} /> : <StartIcon fontSize="small" />}
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {/* Complete */}
                                {canComplete && (
                                  <Tooltip title="Mark Complete">
                                    <IconButton size="small" color="success" disabled={busy}
                                      onClick={() => openComplete(row)}>
                                      {busy ? <CircularProgress size={14} /> : <CompleteIcon fontSize="small" />}
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {/* Cancel */}
                                {canCancel && (
                                  <Tooltip title="Cancel Audit">
                                    <IconButton size="small" color="warning" disabled={busy}
                                      onClick={() => handleCancel(row)}>
                                      <CancelIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {/* Disable */}
                                {canSchedule && <Tooltip title={row.disabled ? 'Enable' : 'Disable'}>
                                  <span>
                                    <IconButton size="small" color={row.disabled ? 'success' : 'error'}
                                      disabled={busy}
                                      onClick={() => handleToggle(row)}
                                      aria-label={`${row.disabled ? 'Enable' : 'Disable'} audit ${row.title}`}>
                                      {row.disabled ? <EnableIcon fontSize="small" /> : <DisableIcon fontSize="small" />}
                                    </IconButton>
                                  </span>
                                </Tooltip>}
                              </Box>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={auditTotal}
              page={auditPage}
              rowsPerPage={auditRpp}
              onPageChange={(_, p) => setAuditPage(p)}
              onRowsPerPageChange={(e) => { setAuditRpp(+e.target.value); setAuditPage(0); }}
              rowsPerPageOptions={[10, 15, 25, 50]}
            />
          </Box>
          </Card>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          TAB 1: USER ACTIVITY TRAIL
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 1 && (
        <>
          <Card sx={{ overflow: 'hidden' }}>
          <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pt: 2, pb: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              placeholder="Search username…"
              size="small" value={trailSearch}
              onChange={(e) => { setTrailSearch(e.target.value); setTrailPage(0); }}
              sx={{ width: 240 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            />
            <TextField
              label="Module" select size="small" sx={{ minWidth: 200 }}
              value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setTrailPage(0); }}
            >
              {KNOWN_MODULES.filter((m) => hasArea(m.value)).map((m) => (
                <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Action" select size="small" sx={{ minWidth: 150 }}
              value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setTrailPage(0); }}
            >
              {KNOWN_ACTIONS.map((a) => (
                <MenuItem key={a} value={a}>{a.replace(/_/g, ' ')}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Done by" select size="small" sx={{ minWidth: 170 }}
              value={whoFilter} onChange={(e) => { setWhoFilter(e.target.value); setTrailPage(0); }}
            >
              <MenuItem value="ALL">Everyone</MenuItem>
              <MenuItem value="STAFF">Own staff</MenuItem>
              <MenuItem value="SUPPORT">BaserasTech support</MenuItem>
            </TextField>
            <TextField label="From" type="date" size="small" value={trailFrom} onChange={(e) => { setTrailFrom(e.target.value); setTrailPage(0); }}
                       InputLabelProps={{ shrink: true }} inputProps={{ max: trailTo || todayStr }} />
            <TextField label="To" type="date" size="small" value={trailTo} onChange={(e) => { setTrailTo(e.target.value); setTrailPage(0); }}
                       InputLabelProps={{ shrink: true }} inputProps={{ min: trailFrom || undefined, max: todayStr }} />
            <Tooltip title="Refresh">
              <IconButton onClick={fetchTrail} disabled={trailLoading}>
                {trailLoading ? <CircularProgress size={20} /> : <RefreshIcon />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Export filtered trail (CSV, max 50k rows)">
              <IconButton color="primary" onClick={async () => {
                try {
                  const res = await exportAuditCsvApi(JSON.parse(trailQuery));
                  const url = URL.createObjectURL(res.data);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                } catch (e) {
                  alert('Export failed — ' + (e.response?.data?.message || e.message));
                }
              }}>
                <DownloadIcon />
              </IconButton>
            </Tooltip>
            {hasPermission('AUDIT_REVIEW') && (
              <Tooltip title={!trailFrom || !trailTo ? 'Choose the period first: From and To' : whoFilter !== 'ALL' ? 'A review covers everyone: set “Done by” to Everyone' : ''}>
                <span><Button variant="outlined" disabled={!trailFrom || !trailTo || trailTo < trailFrom || whoFilter !== 'ALL'} onClick={() => setSignOpen(true)}>Sign off review</Button></span>
              </Tooltip>
            )}
          </Stack>
          <SignReviewDialog open={signOpen} scope={{ from: trailFrom, to: trailTo, ...trailFilters }} onClose={() => setSignOpen(false)}
                            onSigned={() => { showToast('Review signed.'); setTab(2); }} />

          <Typography variant="caption" color="text.secondary" sx={{ px: 2.5, pb: 1.5, display: 'block', borderBottom: '1px solid', borderColor: UI.hairline }}>
            {trailLoading ? 'Loading records…' : `${totalTrail} total records`} · {expandedRows.size > 0 ? `${expandedRows.size} expanded` : 'Click ▶ to expand a row and view change details'}
          </Typography>

          {trailError && <Box sx={{ p: 2 }}><ErrorAlert message={trailError} onRetry={fetchTrail} /></Box>}

          <Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 36, p: 0.5 }} />
                    {['#', 'When', 'User', 'Role', 'Action', 'Area', 'Description', 'IP address', 'Browser'].map((h) => (
                      <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {trailRows.map((row, idx) => {
                    const isExpanded  = expandedRows.has(row.id);
                    const hasDiffData = row.rawOldValue || row.rawNewValue;
                    return (
                      <React.Fragment key={row.id}>
                        <TableRow hover sx={{ bgcolor: isExpanded ? 'primary.50' : 'inherit' }}>
                          <TableCell sx={{ p: 0.5, width: 36 }}>
                            <Tooltip title={isExpanded ? 'Collapse' : 'Expand details'}>
                              <IconButton size="small" onClick={() => toggleExpand(row.id)}
                                sx={{ opacity: hasDiffData || row.requestUri !== '-' ? 1 : 0.3 }}>
                                {isExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" color="text.disabled">
                              {trailPage * trailRpp + idx + 1}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="caption" fontFamily="monospace">
                              {formatTimestamp(row.timestamp)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Avatar sx={{ width: 26, height: 26, fontSize: 11, bgcolor: 'primary.light' }}>
                                {row.name?.[0]?.toUpperCase() || '?'}
                              </Avatar>
                              <Box>
                                <Typography variant="caption" fontWeight={600} display="block" noWrap>{row.name}</Typography>
                                {row.username !== '—' && (
                                  <Typography variant="caption" color="text.secondary">@{row.username}</Typography>
                                )}
                                {row.support && <Chip label="BaserasTech support" size="small" color="warning" variant="outlined" sx={{ display: 'flex', width: 'fit-content', height: 18, fontSize: 10, mt: 0.25 }} />}
                              </Box>
                            </Box>
                          </TableCell>
                          <TableCell>
                            {row.role !== '—'
                              ? <Chip label={row.role} size="small" variant="outlined"
                                  color={row.role === 'SUPER_ADMIN' ? 'error' : row.role === 'ADMIN' ? 'primary' : row.role === 'MANAGER' ? 'secondary' : 'default'}
                                  sx={{ fontSize: 10 }} />
                              : <Typography variant="caption" color="text.disabled">—</Typography>}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Box sx={{ color: ACTION_COLOR[row.severity], display: 'flex' }}>
                                {ACTION_ICON[row.action] || <ViewIcon fontSize="small" />}
                              </Box>
                              <Chip
                                label={row.action?.replace(/_/g, ' ')}
                                size="small"
                                sx={{
                                  fontSize: 10, fontWeight: 600,
                                  bgcolor: `${ACTION_COLOR[row.severity]}18`,
                                  color:   ACTION_COLOR[row.severity],
                                  border:  `1px solid ${ACTION_COLOR[row.severity]}40`,
                                }}
                              />
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Chip label={row.module} size="small" variant="outlined" sx={{ fontSize: 10 }} />
                          </TableCell>
                          <TableCell sx={{ maxWidth: 260 }}>
                            {/* Description can carry Quill HTML (actor remark /
                                justification / approval comment). SafeHtml in
                                plain mode strips tags so the table row stays
                                single-line and legible; expand the row to see
                                the full rich-text diff in DiffViewer. */}
                            <SafeHtml html={row.description} plain maxLines={2}
                                      sx={{ fontSize: 12 }} />
                            {row.signatureReason && (
                              <Tooltip arrow placement="top"
                                       title={row.signatureMeaning ? `Signed for: ${row.signatureMeaning}` : ''}>
                                <Typography variant="caption" color="text.secondary"
                                            sx={{ display: 'block', mt: 0.3, fontStyle: 'italic' }}>
                                  Reason: {row.signatureReason}
                                </Typography>
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" fontFamily="monospace" color="text.secondary">{row.ipAddress}</Typography>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip
                              title={row.userAgent !== '-' ? row.userAgent : ''}
                              placement="top"
                              arrow
                              disableHoverListener={row.userAgent === '-'}>
                              <Typography variant="caption" color="text.secondary">
                                {row.userAgent !== '-'
                                  ? formatUserAgent(row.userAgent)
                                  : '—'}
                              </Typography>
                            </Tooltip>
                          </TableCell>
                        </TableRow>

                        {/* Expandable detail row */}
                        <TableRow>
                          <TableCell colSpan={TRAIL_COL_SPAN} sx={{ p: 0, border: isExpanded ? undefined : 'none' }}>
                            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                              <DiffViewer
                                oldValue={row.rawOldValue}
                                newValue={row.rawNewValue}
                                requestUri={row.requestUri}
                                durationMs={row.durationMs}
                                outcome={row.outcome}
                                errorMessage={row.errorMessage}
                              />
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      </React.Fragment>
                    );
                  })}

                  {trailLoading && trailRows.length === 0 && Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={`sk-${i}`}>
                      <TableCell colSpan={TRAIL_COL_SPAN}>
                        <Skeleton variant="rounded" animation="wave" height={18} width={`${60 + ((i * 13) % 35)}%`} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {!trailLoading && trailRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={TRAIL_COL_SPAN} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        No audit logs found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={totalTrail}
              page={trailPage}
              rowsPerPage={trailRpp}
              onPageChange={(_, p) => setTrailPage(p)}
              onRowsPerPageChange={(e) => { setTrailRpp(+e.target.value); setTrailPage(0); }}
              rowsPerPageOptions={[10, 15, 25, 50, 100]}
            />
          </Box>
          </Card>
        </>
      )}

      {/* ── Schedule / Edit Dialog ── */}
      <AuditDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditAudit(null); }}
        onSaved={onSaved}
        editAudit={editAudit}
      />

      {/* ── Complete Dialog (findings + observations) ── */}
      <CompleteDialog
        open={completeOpen}
        onClose={() => { setCompleteOpen(false); setCompleteTarget(null); }}
        onConfirm={handleComplete}
        audit={completeTarget}
        busy={completeTarget ? !!actionBusy[completeTarget.id] : false}
      />

      <AuditWorkDialog audit={workOf} canWork={canRun} onClose={() => setWorkOf(null)} onReport={printReport} />

      <FindingsDialog audit={findingsOf} canRecord={canRun} onClose={() => setFindingsOf(null)}
                      onChanged={() => { fetchAudits(auditPage, auditRpp); fetchAllAudits(); }} />

      {/* ── Toast ── */}
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={toast.severity} variant="filled"
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          sx={{ width: '100%' }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AuditPage;
