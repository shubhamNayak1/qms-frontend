import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box, Button, Chip, TextField, InputAdornment,
  IconButton, Tooltip, Typography,
  MenuItem, Select, FormControl, InputLabel,
  FormControlLabel, Switch, Card, Stack,
  Link,   // P1 · Batch-6 — clickable record-id in grid
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, Refresh as RefreshIcon,
  OpenInNew as OpenIcon,
  ErrorOutline as OverdueIcon,
  TaskAlt as ClosedIcon,
  Inventory2Outlined as OpenRecIcon,
  Schedule as SoonIcon,
  Speed as OnTimeIcon,
  AssignmentInd as MineIcon,
  MoreHoriz as MoreIcon,
  // Phase 4 Stage 9E — Bulk import.
  UploadFile as ImportIcon,
  Download as TemplateIcon, FileDownloadOutlined as ExportIcon, LockOutlined as NoRightIcon,
} from '@mui/icons-material';
import { Menu, Dialog, DialogTitle, DialogContent, DialogActions, Alert } from '@mui/material';
import { downloadBlob, exportQmsGridApi } from '../../api/qmsReportsApi';
import { uploadQmsImportApi, downloadQmsImportTemplateApi } from '../../api/qmsImportApi';
import { useLocation, useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import DataTable from '../../components/DataTable';
import ErrorAlert from '../../components/ErrorAlert';
import { formatDate } from '../../utils/helpers';
import { ROUTES } from '../../utils/constants';
import { useAuth } from '../../store/AuthContext';
import {
  getCapasApi, getDeviationsApi, getIncidentsApi,
  getComplaintsApi, getChangeControlsApi,
} from '../../api/qmsApi';
import { getDashboardInsightsApi, getQmsWorklistApi } from '../../api/dashboardTileApi';
import { KpiStrip, Segmented, DueCell, EmptyState, UI } from '../../components/ui';
import {
  STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS, MODULE_META,
} from './qmsConstants';
import RecordDetailDrawer from './RecordDetailDrawer';
import SavedViewBar from './SavedViewBar';
import {
  CreateCapaDialog, CreateDeviationDialog, CreateIncidentDialog,
  CreateChangeControlDialog, CreateComplaintDialog,
} from './CreateRecordDialogs';

// ── Shared status chip ────────────────────────────────────────────────────────
const StatusChip = ({ status }) => (
  <Chip
    label={STATUS_LABELS[status] || status?.replace(/_/g, ' ') || '—'}
    size="small"
    color={STATUS_COLORS[status] || 'default'}
  />
);

const PriorityChip = ({ priority }) => (
  <Chip label={priority || '—'} size="small" color={PRIORITY_COLORS[priority] || 'default'} variant="outlined" />
);

// ── Row normalizers ───────────────────────────────────────────────────────────
const refNum = (r, prefix) =>
  r.recordNumber || r.capaNumber || r.deviationNumber ||
  r.incidentNumber || r.complaintNumber || r.ccNumber ||
  `${prefix}-${r.id}`;

const normCapa = (r) => ({
  id: r.id,
  refNumber: refNum(r, 'CAPA'),
  title: r.title,
  capaType: r.capaType || '—',
  source: r.source || '—',
  department: r.department || '—',
  assignedTo: r.assignedToName || '—',
  priority: r.priority,
  status: r.status,
  dueDate: r.dueDate,
  overdue: r.overdue,
  disabled: r.disabled || false,
});
const normDeviation = (r) => ({
  id: r.id,
  refNumber: refNum(r, 'DEV'),
  title: r.title,
  deviationType: r.deviationType || '—',
  department: r.department || '—',
  productBatch: r.productBatch || '—',
  priority: r.priority,
  status: r.status,
  createdAt: r.createdAt,
  overdue: r.overdue,
  disabled: r.disabled || false,
});
const normIncident = (r) => ({
  id: r.id,
  refNumber: refNum(r, 'INC'),
  title: r.title,
  incidentType: r.incidentType || '—',
  incidentSubType: r.incidentSubType || '—',
  severity: r.severity || r.priority,
  priority: r.priority,
  status: r.status,
  occurrenceDate: r.occurrenceDate || r.createdAt,
  overdue: r.overdue,
  disabled: r.disabled || false,
});
const normComplaint = (r) => ({
  id: r.id,
  refNumber: refNum(r, 'MAC'),
  title: r.title,
  customerName: r.customerName || '—',
  productName: r.productName || '—',
  complaintCategory: r.complaintCategory || '—',
  priority: r.priority,
  status: r.status,
  receivedDate: r.receivedDate || r.createdAt,
  overdue: r.overdue,
  disabled: r.disabled || false,
});
const normChangeControl = (r) => ({
  id: r.id,
  refNumber: refNum(r, 'CC'),
  title: r.title,
  changeType: r.changeType || '—',
  // Round-3 R20: the home-page Risk column reads from `category` (set by
  // QA at Phase 1 — Critical / Major / Minor), falling back to the legacy
  // riskLevel column for older records.
  riskLevel: r.category || r.riskLevel || '—',
  priority: r.priority,
  status: r.status,
  implementationDate: r.implementationDate,
  // Stage 15A (Batch-1 #4) — TRACKQS-requested columns surfaced from the
  // existing QmsBaseResponse fields (createdAt, targetCompletionDate,
  // raisedByName, assignedToName, closedDate). No backend change needed.
  initiatedDate: r.createdAt,
  tcd:           r.targetCompletionDate,
  initiator:     r.raisedByName || '—',
  pendingWith:   ['CLOSED', 'CANCELLED', 'REJECTED'].includes(r.status) ? '—' : (r.assignedToName || '—'),
  approvedOn:    r.status === 'CLOSED' ? (r.closedDate || r.approvedAt) : null,
  overdue: r.overdue,
  disabled: r.disabled || false,
});


// ── Columns per module ────────────────────────────────────────────────────────
const DisabledBadge = ({ disabled }) =>
  disabled ? <Chip label="Disabled" size="small" color="default" variant="outlined"
    sx={{ fontSize: '0.6rem', height: 16, mt: 0.25 }} /> : null;

const makeColumns = (openDetail) => ({
  // Round-3 R1: per-module column widths tuned so the table fits a typical
  // ~1100px laptop viewport without horizontal scroll. Priority dropped on
  // CC (replaced by Risk per R20). Title columns flex; everything else uses
  // tight minWidths.
  capa: [
    /* P1 · Batch-6 — record-id link. Clicking the record number opens
       the detail drawer so operators cite + navigate in one motion. */
    { field: 'refNumber',   headerName: 'CAPA #',      minWidth: 110,
      renderCell: (r) => <Link component="button" underline="hover"
        onClick={() => openDetail(r.id)} sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap', fontWeight: 600 }}>
        {r.refNumber || '—'}</Link> },
    { field: 'title',       headerName: 'Title',        minWidth: 180,
      renderCell: (r) => <Box sx={{ opacity: r.disabled ? 0.55 : 1 }}><Typography variant="body2" noWrap>{r.title}</Typography><DisabledBadge disabled={r.disabled} /></Box> },
    { field: 'capaType',    headerName: 'Type',         minWidth: 90 },
    { field: 'source',      headerName: 'Source',       minWidth: 90 },
    { field: 'department',  headerName: 'Dept',         minWidth: 90 },
    { field: 'priority',    headerName: 'Priority',     minWidth: 90, renderCell: (r) => <PriorityChip priority={r.priority} /> },
    { field: 'status',      headerName: 'Status',       minWidth: 160, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'dueDate',     headerName: 'Due',          minWidth: 90, renderCell: (r) => formatDate(r.dueDate) },
    { field: 'actions',     headerName: '',             minWidth: 48,  align: 'right',
      renderCell: (r) => <Tooltip title="View"><IconButton size="small" onClick={() => openDetail(r.id)}><OpenIcon fontSize="small" /></IconButton></Tooltip> },
  ],
  deviation: [
    { field: 'refNumber',     headerName: 'DEV #',       minWidth: 110,
      renderCell: (r) => <Link component="button" underline="hover"
        onClick={() => openDetail(r.id)} sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap', fontWeight: 600 }}>
        {r.refNumber || '—'}</Link> },
    { field: 'title',         headerName: 'Title',        minWidth: 180,
      renderCell: (r) => <Box sx={{ opacity: r.disabled ? 0.55 : 1 }}><Typography variant="body2" noWrap>{r.title}</Typography><DisabledBadge disabled={r.disabled} /></Box> },
    { field: 'deviationType', headerName: 'Type',         minWidth: 90 },
    { field: 'department',    headerName: 'Dept',         minWidth: 90 },
    { field: 'productBatch',  headerName: 'Batch',        minWidth: 90 },
    { field: 'priority',      headerName: 'Priority',     minWidth: 90, renderCell: (r) => <PriorityChip priority={r.priority} /> },
    { field: 'status',      headerName: 'Status',       minWidth: 160, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'createdAt',     headerName: 'Reported',     minWidth: 90, renderCell: (r) => formatDate(r.createdAt) },
    { field: 'actions',       headerName: '',             minWidth: 48,  align: 'right',
      renderCell: (r) => <Tooltip title="View"><IconButton size="small" onClick={() => openDetail(r.id)}><OpenIcon fontSize="small" /></IconButton></Tooltip> },
  ],
  incident: [
    { field: 'refNumber',      headerName: 'INC #',        minWidth: 110,
      renderCell: (r) => <Link component="button" underline="hover"
        onClick={() => openDetail(r.id)} sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap', fontWeight: 600 }}>
        {r.refNumber || '—'}</Link> },
    { field: 'title',          headerName: 'Title',         minWidth: 180,
      renderCell: (r) => <Box sx={{ opacity: r.disabled ? 0.55 : 1 }}><Typography variant="body2" noWrap>{r.title}</Typography><DisabledBadge disabled={r.disabled} /></Box> },
    { field: 'incidentType',   headerName: 'Type',          minWidth: 90 },
    { field: 'incidentSubType',headerName: 'Sub-Type',      minWidth: 90 },
    { field: 'severity',       headerName: 'Severity',      minWidth: 80,  renderCell: (r) => <Chip label={r.severity || '—'} size="small" color={PRIORITY_COLORS[r.severity?.toUpperCase()] || 'default'} variant="outlined" /> },
    { field: 'priority',       headerName: 'Priority',      minWidth: 90, renderCell: (r) => <PriorityChip priority={r.priority} /> },
    { field: 'status',      headerName: 'Status',       minWidth: 160, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'occurrenceDate', headerName: 'Date',          minWidth: 90, renderCell: (r) => formatDate(r.occurrenceDate) },
    { field: 'actions',        headerName: '',              minWidth: 48,  align: 'right',
      renderCell: (r) => <Tooltip title="View"><IconButton size="small" onClick={() => openDetail(r.id)}><OpenIcon fontSize="small" /></IconButton></Tooltip> },
  ],
  marketComplaint: [
    { field: 'refNumber',        headerName: 'MAC #',         minWidth: 110,
      renderCell: (r) => <Link component="button" underline="hover"
        onClick={() => openDetail(r.id)} sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap', fontWeight: 600 }}>
        {r.refNumber || '—'}</Link> },
    { field: 'title',            headerName: 'Complaint',      minWidth: 170,
      renderCell: (r) => <Box sx={{ opacity: r.disabled ? 0.55 : 1 }}><Typography variant="body2" noWrap>{r.title}</Typography><DisabledBadge disabled={r.disabled} /></Box> },
    { field: 'customerName',     headerName: 'Customer',       minWidth: 110 },
    { field: 'productName',      headerName: 'Product',        minWidth: 100 },
    { field: 'complaintCategory',headerName: 'Category',       minWidth: 90 },
    { field: 'priority',         headerName: 'Priority',       minWidth: 90, renderCell: (r) => <PriorityChip priority={r.priority} /> },
    { field: 'status',      headerName: 'Status',       minWidth: 160, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'receivedDate',     headerName: 'Received',       minWidth: 90, renderCell: (r) => formatDate(r.receivedDate) },
    { field: 'actions',          headerName: '',               minWidth: 48,  align: 'right',
      renderCell: (r) => <Tooltip title="View"><IconButton size="small" onClick={() => openDetail(r.id)}><OpenIcon fontSize="small" /></IconButton></Tooltip> },
  ],
  changeControl: [
    // Round-3 R1: Impl. Date column dropped (cluttered the row).
    // Round-3 R20: Priority column replaced by Risk (Critical/Major/Minor).
    // Stage 15A (Batch-1 #4): TRACKQS-requested columns added — Initiated
    // Date, TCD, Initiator, Pending With, Approved On. All sourced from
    // the existing QmsBaseResponse fields.
    { field: 'refNumber',        headerName: 'CC #',           minWidth: 110,
      renderCell: (r) => <Link component="button" underline="hover"
        onClick={() => openDetail(r.id)} sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap', fontWeight: 600 }}>
        {r.refNumber || '—'}</Link> },
    { field: 'title',            headerName: 'Change Title',    minWidth: 180,
      renderCell: (r) => <Box sx={{ opacity: r.disabled ? 0.55 : 1 }}><Typography variant="body2" noWrap>{r.title}</Typography><DisabledBadge disabled={r.disabled} /></Box> },
    { field: 'changeType',       headerName: 'Type',            minWidth: 90 },
    { field: 'riskLevel',        headerName: 'Risk',            minWidth: 80,
      renderCell: (r) => r.riskLevel && r.riskLevel !== '—'
        ? <Chip label={r.riskLevel} size="small"
                color={r.riskLevel === 'Critical' ? 'error'
                     : r.riskLevel === 'Major'    ? 'warning'
                     : r.riskLevel === 'Minor'    ? 'info' : 'default'}
                variant="outlined" />
        : <Typography variant="caption" color="text.disabled">—</Typography> },
    { field: 'initiatedDate',    headerName: 'Initiated',       minWidth: 100,
      renderCell: (r) => formatDate(r.initiatedDate) },
    { field: 'tcd',              headerName: 'TCD',             minWidth: 100,
      renderCell: (r) => formatDate(r.tcd) },
    { field: 'initiator',        headerName: 'Initiator',       minWidth: 130,
      renderCell: (r) => <Typography variant="body2" noWrap>{r.initiator}</Typography> },
    { field: 'pendingWith',      headerName: 'Pending With',    minWidth: 130,
      renderCell: (r) => <Typography variant="body2" noWrap>{r.pendingWith}</Typography> },
    { field: 'status',      headerName: 'Status',       minWidth: 160, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'approvedOn',       headerName: 'Approved On',     minWidth: 100,
      renderCell: (r) => r.approvedOn ? formatDate(r.approvedOn) : <Typography variant="caption" color="text.disabled">—</Typography> },
    { field: 'actions',          headerName: '',                minWidth: 48,  align: 'right',
      renderCell: (r) => <Tooltip title="View"><IconButton size="small" onClick={() => openDetail(r.id)}><OpenIcon fontSize="small" /></IconButton></Tooltip> },
  ],
});

/** Start of the permission names of each module, e.g. COMPLAINT_CREATE. */
const PERMISSION_TYPES = {
  capa: 'CAPA', deviation: 'DEVIATION', incident: 'INCIDENT', marketComplaint: 'COMPLAINT', changeControl: 'CHANGE_CONTROL',
};
const RECORD_TYPES = {
  capa:            'CAPA',
  deviation:       'DEVIATION',
  incident:        'INCIDENT',
  marketComplaint: 'MARKET_COMPLAINT',
  changeControl:   'CHANGE_CONTROL',
};

const TABS = [
  { label: 'CAPA',             key: 'capa',            path: ROUTES.QMS_CAPA },
  { label: 'Deviation',        key: 'deviation',        path: ROUTES.QMS_DEVIATION },
  { label: 'Incident',         key: 'incident',         path: ROUTES.QMS_INCIDENT },
  { label: 'Market Complaint', key: 'marketComplaint',  path: ROUTES.QMS_MARKET_COMPLAINT },
  { label: 'Change Control',   key: 'changeControl',    path: ROUTES.QMS_CHANGE_CONTROL },
];

// Resolve URL pathname → tab index (default 0 = CAPA)
const pathToTabIndex = (pathname) => {
  const idx = TABS.findIndex((t) => pathname === t.path || pathname.startsWith(t.path + '/'));
  return idx >= 0 ? idx : 0;
};

const STATUS_FILTER_OPTS = [
  '', 'DRAFT', 'PENDING_HOD', 'PENDING_QA_REVIEW', 'PENDING_DEPT_COMMENT',
  'PENDING_RA_REVIEW', 'PENDING_SITE_HEAD', 'PENDING_CUSTOMER_COMMENT',
  'PENDING_HEAD_QA', 'PENDING_INVESTIGATION', 'PENDING_ATTACHMENTS',
  'PENDING_CLOSURE', 'PENDING_CLOSURE_HOD', 'PENDING_VERIFICATION', 'PENDING_VERIFICATION_REVIEW', 'PENDING_FINAL_CLOSURE',
  'REJECTED', 'CLOSED', 'CANCELLED',
];

// ── Main Page ─────────────────────────────────────────────────────────────────
const QmsPage = () => {
  const location = useLocation();
  const navigate  = useNavigate();
  const { user, isSuperAdmin, canQms, seesQms, hasPermission } = useAuth();
  // Super admin records aren't bound to a department, so they can always
  // Create; everyone else needs an assigned department before the Create
  // dialog will even accept a submit — show the button disabled with a
  // tooltip instead of bouncing them inside the dialog.
  // The system administrator manages users and settings only; QMS records
  // are raised and approved by role users (segregation of duties).
  const createKey = TABS[pathToTabIndex(location.pathname)].key;
  const hasCreate = canQms(PERMISSION_TYPES[createKey], 'CREATE');
  const canCreate = hasCreate && !!user?.departmentId;
  const createBlockedReason = isSuperAdmin
    ? 'The system administrator can view QMS records but cannot create, review or approve them. Sign in as a user with a QMS role.'
    : !hasCreate ? 'You do not have the permission to create these records. An admin can give it in Admin > Permissions.'
    : 'Your profile has no department assigned. Ask an admin to set one before creating records.';

  // Tab index is derived from the URL
  const tab = useMemo(() => pathToTabIndex(location.pathname), [location.pathname]);

  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);
  const [search,      setSearch]      = useState('');
  const [statusFilter,setStatusFilter]= useState('');
  const [page,        setPage]        = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [totalCounts, setTotalCounts] = useState({});

  const [rows, setRows] = useState({
    capa: [], deviation: [], incident: [], marketComplaint: [], changeControl: [],
  });
  // Insights for the module strip, open counts for the module switch, and
  // per-record meta (deadline, age, who it waits on) for the list.
  const [modInsights, setModInsights] = useState(null);
  const [allInsights, setAllInsights] = useState(null);
  const [worklist,    setWorklist]    = useState(null);
  // Queue: whose records to list. Starts on "Waiting on me" when the user
  // has work waiting in this module.
  const [queue, setQueue] = useState(null);         // 'mine' | 'raised' | 'overdue' | 'all'

  // Detail drawer state — synced to the URL so a record can be bookmarked
  // and shared. ?record=<id> opens the drawer for the current tab's module;
  // closing the drawer clears the param without a navigation.
  const [detailOpen,    setDetailOpen]    = useState(false);
  const [detailId,      setDetailId]      = useState(null);
  const [detailModule,  setDetailModule]  = useState(null);

  // Create dialog state (one per module)
  const [createOpen, setCreateOpen] = useState({
    capa: false, deviation: false, incident: false, marketComplaint: false, changeControl: false,
  });
  const [includeDisabled, setIncludeDisabled] = useState(false);

  const currentKey = TABS[tab].key;
  const mayView = seesQms(PERMISSION_TYPES[currentKey]);

  const FETCH_APIS = {
    capa:           (p) => getCapasApi(p),
    deviation:      (p) => getDeviationsApi(p),
    incident:       (p) => getIncidentsApi(p),
    marketComplaint:(p) => getComplaintsApi(p),
    changeControl:  (p) => getChangeControlsApi(p),
  };
  const NORM_FNS = {
    capa: normCapa, deviation: normDeviation, incident: normIncident,
    marketComplaint: normComplaint, changeControl: normChangeControl,
  };

  const meta = useMemo(() => worklist?.records || {}, [worklist]);
  const queueFilter = useCallback((r) => {
    const m = meta[String(r.id)];
    if (queue === 'mine') return !!m?.myAction;
    if (queue === 'raised') return !!m?.raisedByMe;
    if (queue === 'overdue') return !!m?.overdue;
    return true;
  }, [meta, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchCurrentTab = useCallback(async () => {
    if (queue == null) return;                 // wait until the default queue is chosen
    setLoading(true);
    setError(null);
    // A personal queue is filtered on the client from the per-record meta,
    // so fetch the module in one page and paginate locally.
    const personal = queue !== 'all';
    const params = {
      search: search || undefined,
      status: statusFilter || undefined,
      page: personal ? 0 : page, size: personal ? 1000 : rowsPerPage,
    };
    try {
      const res = await FETCH_APIS[currentKey](params);
      const payload = res.data?.data;
      const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
      let normalized = items.map(NORM_FNS[currentKey]);
      if (!includeDisabled) normalized = normalized.filter((r) => !r.disabled);
      if (personal) {
        normalized = normalized.filter(queueFilter);
        setTotalCounts((prev) => ({ ...prev, [currentKey]: normalized.length }));
        normalized = normalized.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
      } else {
        setTotalCounts((prev) => ({ ...prev, [currentKey]: payload?.totalElements ?? items.length }));
      }
      setRows((prev) => ({ ...prev, [currentKey]: normalized }));
    } catch {
      setError('Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [currentKey, search, statusFilter, page, rowsPerPage, includeDisabled, queue, queueFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { fetchCurrentTab(); }, [fetchCurrentTab]);

  // Redirect bare /qms → /qms/capa so URL is always explicit
  useEffect(() => {
    if (location.pathname === ROUTES.QMS || location.pathname === ROUTES.QMS + '/') {
      navigate(ROUTES.QMS_CAPA, { replace: true });
    }
  }, [location.pathname, navigate]);

  // Stage 15A (Batch-1 #1): accept /qms/:recordType/:id as the canonical
  // deep-link form. We normalise it to /qms/:recordType?record=:id so the
  // existing drawer-sync keeps working — this keeps print, refresh and
  // browser-back unchanged while giving emails/bookmarks a stable URL.
  useEffect(() => {
    const parts = location.pathname.split('/').filter(Boolean); // ['qms', 'change-control', '42']
    if (parts[0] !== 'qms' || parts.length < 3) return;
    const trailing = parts[parts.length - 1];
    if (!/^\d+$/.test(trailing)) return;
    const tabPath  = '/' + parts.slice(0, 2).join('/');
    const qs       = new URLSearchParams(location.search);
    qs.set('record', trailing);
    navigate({ pathname: tabPath, search: `?${qs.toString()}` }, { replace: true });
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Insight numbers + per-record meta — reloaded on tab change and after
  // every create / workflow action so the page never goes stale.
  const fetchInsights = useCallback(() => {
    if (!mayView) return Promise.resolve(null);
    const rt = RECORD_TYPES[currentKey];
    getDashboardInsightsApi(rt).then((r) => setModInsights(r.data?.data || null)).catch(() => setModInsights(null));
    getDashboardInsightsApi().then((r) => setAllInsights(r.data?.data || null)).catch(() => {});
    return getQmsWorklistApi(rt).then((r) => { const w = r.data?.data || null; setWorklist(w); return w; })
      .catch(() => { setWorklist(null); return null; });
  }, [currentKey, mayView]);
  useEffect(() => {
    setQueue(null);
    setModInsights(null);   // don't show the previous module's numbers under the new title
    setWorklist(null);
    if (mayView) fetchInsights().then((w) => setQueue(w && w.myActionCount > 0 ? 'mine' : 'all'));
  }, [fetchInsights, mayView]);
  const refreshAll = useCallback(() => { fetchInsights(); fetchCurrentTab(); }, [fetchInsights, fetchCurrentTab]);

  const openDetail = (id) => {
    setDetailId(id);
    setDetailModule(currentKey);
    setDetailOpen(true);
    // Mirror the open state into the URL so the drawer is bookmarkable.
    // Using navigate(..., { replace: false }) means the browser back button
    // closes the drawer rather than leaving the tab.
    const params = new URLSearchParams(location.search);
    params.set('record', id);
    navigate({ pathname: location.pathname, search: `?${params.toString()}` });
  };

  const closeDetail = () => {
    setDetailOpen(false);
    const params = new URLSearchParams(location.search);
    if (params.has('record')) {
      params.delete('record');
      const q = params.toString();
      navigate({ pathname: location.pathname, search: q ? `?${q}` : '' }, { replace: true });
    }
  };

  // Deep-link / back-button sync: on mount and on URL change, read ?record=
  // and open the drawer if a value is present but the state hasn't caught up.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlId = params.get('record');
    if (urlId) {
      const id = Number(urlId);
      if (!Number.isNaN(id) && (!detailOpen || detailId !== id)) {
        setDetailId(id);
        setDetailModule(currentKey);
        setDetailOpen(true);
      }
    } else if (detailOpen) {
      // Back button removed the param — close the drawer.
      setDetailOpen(false);
    }
  }, [location.search, currentKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeCreate = (key) => setCreateOpen((p) => ({ ...p, [key]: false }));
  const afterCreate = (key) => { closeCreate(key); refreshAll(); };

  // L5 reverted (2026-10-11): the two-button "Initiate / with details…"
  // split confused testers. Only the full Create dialog remains.
  const openCreate = () => setCreateOpen((p) => ({ ...p, [currentKey]: true }));

  // Reports live on the Reports page (library + report builder), not here.
  const [moreAnchor, setMoreAnchor]       = useState(null);

  // ─── Phase 4 Stage 9E — Bulk import ────────────────────────
  const [importOpen, setImportOpen]     = useState(false);
  const [importFile, setImportFile]     = useState(null);
  const [importBusy, setImportBusy]     = useState(false);
  const [importErr, setImportErr]       = useState(null);
  const [importResult, setImportResult] = useState(null);

  const openImport = () => {
    setImportFile(null); setImportErr(null); setImportResult(null);
    setImportOpen(true);
  };

  const downloadTemplate = async () => {
    try {
      const rt = RECORD_TYPES[currentKey];
      const r = await downloadQmsImportTemplateApi(rt);
      downloadBlob(r, `${rt.toLowerCase()}-import-template.xlsx`);
    } catch (err) {
      setImportErr(err.response?.data?.message || 'Template download failed.');
    }
  };

  const submitImport = async () => {
    if (!importFile) { setImportErr('Pick an .xlsx file first.'); return; }
    const rt = RECORD_TYPES[currentKey];
    setImportBusy(true); setImportErr(null); setImportResult(null);
    try {
      const { data } = await uploadQmsImportApi(rt, importFile);
      setImportResult(data?.data || null);
      await fetchCurrentTab();
    } catch (err) {
      setImportErr(err.response?.data?.message || 'Import failed.');
    } finally { setImportBusy(false); }
  };

  // Every record of this type that matches the search and stage filter.
  const [exportAnchor, setExportAnchor] = useState(null);
  const [exporting, setExporting] = useState(false);
  const exportList = async (format) => {
    setExportAnchor(null);
    setExporting(true);
    try {
      const res = await exportQmsGridApi(RECORD_TYPES[currentKey],
        { format, scope: 'all', status: statusFilter, search });
      downloadBlob(res, `${currentKey}-list.${format}`);
    } catch (err) {
      setError(err.response?.status === 403 ? 'You may not export this list.' : 'The export failed. Please try again.');
    } finally { setExporting(false); }
  };

  // Columns: the module's own columns, then "Waiting on" and a computed
  // "Due" (same deadline rule as the dashboard). Columns whose values are
  // blank on every row are dropped so the table only shows what's filled.
  const KEEP = new Set(['refNumber', 'title', 'status', 'priority', 'actions']);
  const REPLACED = new Set(['dueDate', 'tcd', 'pendingWith']);
  const blank = (v) => v == null || v === '' || v === '—';
  const columns = useMemo(() => {
    const base = makeColumns(openDetail)[currentKey].filter((c) => !REPLACED.has(c.field));
    const list = rows[currentKey] || [];
    const sameDept = list.length > 0 && list.every((r) => r.department === list[0].department);
    const visible = base.filter((c) => {
      if (c.field === 'department') return !sameDept;    // one-department view: the column adds nothing
      return KEEP.has(c.field) || list.length === 0 || list.some((r) => !blank(r[c.field]));
    });
    const extra = [
      { field: 'waitingOn', headerName: 'Waiting on', minWidth: 130, renderCell: (r) => {
          const m = meta[String(r.id)];
          if (!m?.waitingOn) return <Typography variant="body2" color="text.disabled">—</Typography>;
          return m.myAction
            ? <Chip size="small" icon={<MineIcon />} label="You" sx={{ fontWeight: 700, bgcolor: '#E8F0FE', color: '#1565C0', '& .MuiChip-icon': { color: '#1565C0' } }} />
            : <Typography variant="body2" sx={{ textTransform: 'capitalize' }} noWrap>{m.waitingOn}</Typography>;
        } },
      { field: 'due', headerName: 'Due', minWidth: 110, renderCell: (r) => <DueCell meta={meta[String(r.id)]} /> },
      { field: 'age', headerName: 'Age', minWidth: 60, align: 'right', renderCell: (r) => {
          const m = meta[String(r.id)];
          return m?.ageDays == null ? '—' : <Typography variant="body2" color="text.secondary">{m.ageDays}d</Typography>;
        } },
    ];
    const at = visible.findIndex((c) => c.field === 'actions');
    return at < 0 ? [...visible, ...extra] : [...visible.slice(0, at), ...extra, ...visible.slice(at)];
  }, [currentKey, rows, meta]); // eslint-disable-line react-hooks/exhaustive-deps

  const k = modInsights?.kpis || {};
  const trend = modInsights?.weeklyTrend || [];
  const modLabel = MODULE_META[currentKey]?.label || '';
  const moduleCounts = Object.fromEntries((allInsights?.byModule || []).map((m) => [m.module, m]));
  const pickQueue = (q) => { setQueue(q); setPage(0); };
  // A new search looks in every record the person may see; a queue can then narrow it down.
  const startSearch = (text) => { if (text && !search) setQueue('all'); setSearch(text); setPage(0); };


  return (
    <Box>
      <PageHeader
        title="Quality Management"
        subtitle="Raise, review and close quality events. Records waiting on you are shown first."
        breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'QMS' }]}
        action={
          <>
            {canQms(PERMISSION_TYPES[currentKey], 'EXPORT') && (
              <>
                <Button variant="outlined" startIcon={<ExportIcon />} disabled={exporting}
                        onClick={(e) => setExportAnchor(e.currentTarget)}>
                  {exporting ? 'Exporting…' : 'Export'}
                </Button>
                <Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
                  <MenuItem onClick={() => exportList('xlsx')}>Excel (.xlsx)</MenuItem>
                  <MenuItem onClick={() => exportList('pdf')}>PDF for printing</MenuItem>
                  <MenuItem onClick={() => exportList('csv')}>CSV</MenuItem>
                </Menu>
              </>
            )}
            {canQms(PERMISSION_TYPES[currentKey], 'BULK_IMPORT') && (
            <Tooltip title="More: bulk import">
              <IconButton aria-label="More actions" onClick={(e) => setMoreAnchor(e.currentTarget)}
                          sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}>
                <MoreIcon />
              </IconButton>
            </Tooltip>
            )}
            <Menu anchorEl={moreAnchor} open={!!moreAnchor} onClose={() => setMoreAnchor(null)}>
              <MenuItem onClick={() => { setMoreAnchor(null); openImport(); }}>
                <ImportIcon fontSize="small" sx={{ mr: 1 }} /> Bulk import from Excel…
              </MenuItem>
            </Menu>
            <Tooltip title={canCreate ? '' : createBlockedReason} disableHoverListener={canCreate}>
              <span>
                <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate} disabled={!canCreate}>
                  New {modLabel}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />


      {/* Module switch with open / overdue counts */}
      <Box sx={{ mb: 2 }}>
        <Segmented
          ariaLabel="QMS module"
          value={tab}
          onChange={(v) => { if (v === 'registers') { navigate(ROUTES.QMS_REGISTERS); return; } navigate(TABS[v].path, { replace: true }); setPage(0); setSearch(''); setStatusFilter(''); }}
          options={[...TABS.map((t, i) => {
            const m = moduleCounts[RECORD_TYPES[t.key]];
            return { value: i, label: t.label, count: m ? m.open : undefined, tone: m?.overdue ? 'alert' : undefined };
          }), ...(hasPermission('REGISTER_VIEW') ? [{ value: 'registers', label: 'Quality registers' }] : [])]}
        />
      </Box>

      {/* Headline numbers for this module (placeholders until they arrive) */}
      {mayView && (modInsights || queue == null) && (
        <Box sx={{ mb: 2.5 }}>
          <KpiStrip
            loading={!modInsights} loadingCount={6}
            title={`${modLabel} at a glance`}
            caption={modInsights?.scope}
            items={[
              { key: 'mine', icon: <MineIcon />, label: 'Waiting on you', value: worklist?.myActionCount ?? 0,
                tone: '#1565C0', note: 'records at your stage', onClick: () => pickQueue('mine'), active: queue === 'mine' },
              { key: 'open', icon: <OpenRecIcon />, label: 'Open', value: k.open ?? 0,
                note: `${trend.slice(-4).reduce((x, w) => x + w.raised, 0)} raised in 4 weeks`,
                spark: trend.map((w) => w.raised), onClick: () => pickQueue('all'), active: queue === 'all' },
              { key: 'overdue', icon: <OverdueIcon />, label: 'Overdue', value: k.overdue ?? 0, tone: UI.critical,
                note: k.open ? `${Math.round(((k.overdue || 0) / k.open) * 100)}% of open` : 'nothing open',
                onClick: () => pickQueue('overdue'), active: queue === 'overdue' },
              { key: 'soon', icon: <SoonIcon />, label: 'Due in 7 days', value: k.dueThisWeek ?? 0, tone: UI.warning,
                note: 'reaching target date' },
              { key: 'closed', icon: <ClosedIcon />, label: `Closed in ${new Date().toLocaleDateString('en-GB', { month: 'short' })}`, value: k.closedThisMonth ?? 0,
                note: `${k.closedLastMonth ?? 0} last month`, spark: trend.map((w) => w.closed), sparkColor: UI.series2 },
              { key: 'ontime', icon: <OnTimeIcon />, label: 'Closed on time', value: k.onTimeRate == null ? '—' : `${k.onTimeRate}%`,
                note: k.avgDaysToClose == null ? 'last 90 days' : `avg ${k.avgDaysToClose} days to close` },
            ]}
          />
        </Box>
      )}

      {error && <ErrorAlert message={error} onRetry={fetchCurrentTab} />}
      {isSuperAdmin && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You're signed in as the system administrator. You can view QMS records here, but creating,
          reviewing and approving them is done by users with QMS roles.
        </Alert>
      )}

      {!mayView && (
        <Card>
          <EmptyState icon={<NoRightIcon />} title={`You can’t see ${modLabel} records`}
                      text={`Your account does not have the permission to view them, so this page does not say how many there are. An admin can give it in Admin > Permissions.`} />
        </Card>
      )}

      {/* List card: queue switch + filters on top of the table */}
      {mayView && <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ px: 2, pt: 2, pb: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center',
                   borderBottom: '1px solid', borderColor: UI.hairline }}>
          <Segmented
            size="sm" ariaLabel="Whose records" value={queue || 'all'} onChange={pickQueue}
            options={[
              { value: 'mine',    label: 'Waiting on me', count: worklist ? worklist.myActionCount ?? 0 : undefined },
              { value: 'raised',  label: 'Raised by me',  count: worklist ? worklist.raisedByMeOpenCount ?? 0 : undefined },
              { value: 'overdue', label: 'Overdue',       count: worklist ? worklist.overdueCount ?? 0 : undefined, tone: 'alert' },
              { value: 'all',     label: 'All' },
            ]}
          />
          <Box sx={{ flex: 1 }} />
          <TextField
            placeholder={`Search ${modLabel} records…`} size="small" value={search}
            onChange={(e) => startSearch(e.target.value)} sx={{ width: { xs: '100%', sm: 240 } }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
          />
          <FormControl size="small" sx={{ minWidth: 170 }}>
            <InputLabel>Stage</InputLabel>
            <Select value={statusFilter} label="Stage" onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
              <MenuItem value="">All stages</MenuItem>
              {STATUS_FILTER_OPTS.filter(Boolean).map((st) => (
                <MenuItem key={st} value={st}>{STATUS_LABELS[st] || st}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControlLabel
            control={<Switch size="small" checked={includeDisabled}
                             onChange={(e) => { setIncludeDisabled(e.target.checked); setPage(0); }} />}
            label={<Typography variant="body2" color="text.secondary">Show disabled</Typography>}
          />
          <Tooltip title="Refresh">
            <IconButton onClick={refreshAll} aria-label="Refresh"><RefreshIcon /></IconButton>
          </Tooltip>
        </Box>
        <Box sx={{ px: 2, pt: 1 }}>
          {/* Saved views — pill strip; auto-applies the user's default on first load */}
          <SavedViewBar
            moduleKey={currentKey}
            currentFilters={{ search, statusFilter, includeDisabled }}
            onApply={(f) => {
              startSearch(f?.search ?? ''); setStatusFilter(f?.statusFilter ?? '');
              setIncludeDisabled(!!f?.includeDisabled); setPage(0);
            }}
            onDefaultLoaded={(f) => {
              startSearch(f?.search ?? ''); setStatusFilter(f?.statusFilter ?? '');
              setIncludeDisabled(!!f?.includeDisabled); setPage(0);
            }}
          />
        </Box>
        <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
          <DataTable
            columns={columns}
            rows={rows[currentKey]}
            loading={loading || queue == null}
            totalCount={totalCounts[currentKey] ?? rows[currentKey].length}
            page={page}
            rowsPerPage={rowsPerPage}
            onPageChange={(_, p) => setPage(p)}
            onRowsPerPageChange={(e) => { setRowsPerPage(+e.target.value); setPage(0); }}
            onRowClick={(row) => openDetail(row.id)}
            getRowSx={(row) => (meta[String(row.id)]?.overdue ? { boxShadow: `inset 3px 0 0 ${UI.critical}` } : {})}
            emptyContent={
              queue === 'mine' ? (
                <EmptyState icon={<ClosedIcon />} title="Nothing waiting on you"
                            text={search ? `No ${modLabel} record that waits on you matches the search.` : `No ${modLabel} record is at a stage you act on. Switch to All to browse every record.`}
                            action={<Button size="small" onClick={() => pickQueue('all')}>Show all records</Button>} />
              ) : queue === 'raised' ? (
                <EmptyState icon={<OpenRecIcon />} title="You have no open records here"
                            text={`${modLabel} records you raise will be listed here until they close.`} />
              ) : queue === 'overdue' ? (
                <EmptyState icon={<ClosedIcon />} title="Nothing overdue" text="Every open record is within its target date." />
              ) : (
                <EmptyState icon={<OpenRecIcon />} title={`No ${modLabel} records found`}
                            text={search || statusFilter ? 'Try clearing the search or stage filter.' : `Use “New ${modLabel}” to raise the first one.`} />
              )
            }
          />
        </Box>
      </Card>}

      {/* ── Record Detail Drawer ── */}
      <RecordDetailDrawer
        open={detailOpen}
        onClose={closeDetail}
        recordId={detailId}
        moduleKey={detailModule}
        meta={detailModule === currentKey ? meta[String(detailId)] : undefined}
        onUpdated={refreshAll}
      />

      {/* ── Create Dialogs ── */}
      <CreateCapaDialog          open={createOpen.capa}           onClose={() => closeCreate('capa')}           onCreated={() => afterCreate('capa')} />
      <CreateDeviationDialog     open={createOpen.deviation}       onClose={() => closeCreate('deviation')}       onCreated={() => afterCreate('deviation')} />
      <CreateIncidentDialog      open={createOpen.incident}        onClose={() => closeCreate('incident')}        onCreated={() => afterCreate('incident')} />
      <CreateChangeControlDialog open={createOpen.changeControl}   onClose={() => closeCreate('changeControl')}   onCreated={() => afterCreate('changeControl')} />
      <CreateComplaintDialog     open={createOpen.marketComplaint} onClose={() => closeCreate('marketComplaint')} onCreated={() => afterCreate('marketComplaint')} />

      {/* Phase 4 Stage 9E — Bulk XLSX importer */}
      <Dialog open={importOpen} onClose={() => !importBusy && setImportOpen(false)}
              maxWidth="sm" fullWidth>
        <DialogTitle>Bulk import — {MODULE_META[currentKey]?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Upload an XLSX whose first sheet starts with a header row. Required columns:
              <strong> title, priority</strong>. Optional:
              <code> description, category, department_code, assignee, root_cause</code>.
              <br />Each row becomes one new {MODULE_META[currentKey]?.label} record with
              the same server-side side-effects (record number allocation, workflow init,
              audit trail) as a typed submission.
            </Typography>
            <Button
              variant="text" size="small" startIcon={<TemplateIcon />}
              onClick={downloadTemplate}
              sx={{ alignSelf: 'flex-start' }}
            >
              Download template
            </Button>
            <Button
              component="label" variant="outlined" startIcon={<ImportIcon />}
              disabled={importBusy}
            >
              {importFile ? importFile.name : 'Choose .xlsx file'}
              <input
                type="file" hidden accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => { setImportFile(e.target.files?.[0] || null); setImportResult(null); }}
              />
            </Button>
            {importErr && <Alert severity="error" onClose={() => setImportErr(null)}>{importErr}</Alert>}
            {importResult && (
              <Alert
                severity={importResult.failed === 0 ? 'success' : 'warning'}
                sx={{ '& .MuiAlert-message': { width: '100%' } }}
              >
                <Typography variant="body2" fontWeight={600}>
                  {importResult.ok} created · {importResult.failed} failed
                </Typography>
                {importResult.errors?.length > 0 && (
                  <Box component="ul" sx={{ pl: 2, m: 0, mt: 1, maxHeight: 180, overflow: 'auto' }}>
                    {importResult.errors.map((e, i) => (
                      <li key={i}>
                        <Typography variant="body2">row {e.rowNo}: {e.message}</Typography>
                      </li>
                    ))}
                  </Box>
                )}
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setImportOpen(false)} disabled={importBusy}>
            {importResult ? 'Close' : 'Cancel'}
          </Button>
          <Button variant="contained" onClick={submitImport}
                  disabled={!importFile || importBusy}>
            {importBusy ? 'Importing…' : 'Import'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default QmsPage;
