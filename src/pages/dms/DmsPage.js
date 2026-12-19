import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, TextField, InputAdornment, IconButton, Tooltip, Typography, Alert,
  MenuItem, Select, FormControl, InputLabel, Snackbar, FormControlLabel, Switch,
} from '@mui/material';
import {
  Search as SearchIcon, Refresh as RefreshIcon, CloudUpload as UploadIcon,
  Download as DownloadIcon, Description as DocIcon,
} from '@mui/icons-material';
import PageHeader           from '../../components/PageHeader';
import DataTable            from '../../components/DataTable';
import { Segmented, EmptyState, UI, PageSkeleton } from '../../components/ui';
import { ROUTES }           from '../../utils/constants';
import apiClient            from '../../api/axios';
import {
  getDocumentsApi, downloadDocumentApi, acknowledgeDocumentApi,
} from '../../api/dmsApi';
import UploadDocumentDialog, { DOC_CATEGORIES } from './UploadDocumentDialog';
import DocumentDetailDrawer from './DocumentDetailDrawer';
import {
  ControlDesk, MyDocuments, CategoryChips, RecentlyEffective, StatusChip, STATUS_META,
  categoryLabel, ReviewCell, fmtDocDate,
} from './DmsViews';

const getDmsOverviewApi = () => apiClient.get('/api/v1/dms/overview');

// ── Helpers ────────────────────────────────────────────────────────────────
const todayIso = () => new Date().toISOString().slice(0, 10);
const daysTo = (iso) => Math.round((new Date(`${String(iso).slice(0, 10)}T00:00:00`) - new Date(`${todayIso()}T00:00:00`)) / 864e5);

const normDoc = (d) => ({
  id:             d.id,
  documentNumber: d.docNumber || d.documentNumber || String(d.id),
  title:          d.title || '—',
  category:       d.category,
  version:        d.version || '1.0',
  status:         d.status || 'DRAFT',
  isControlled:   !!d.isControlled,
  disabled:       !!d.disabled,
  owner:          d.ownerName || '—',
  department:     d.department || '—',
  effectiveDate:  d.effectiveDate,
  reviewDate:     d.reviewDate,
  updatedAt:      d.updatedAt || d.createdAt,
  fileSize:       d.fileSizeHuman || '—',
  fileName:       d.originalFilename,
  downloads:      d.downloadCount ?? 0,
});

const triggerBlobDownload = (data, fileName) => {
  const url = URL.createObjectURL(new Blob([data]));
  const a   = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
};

const VIEWS = {
  desk:    { label: 'Control desk', subtitle: 'Approvals, publishing and periodic reviews across the document set.' },
  mine:    { label: 'My documents', subtitle: 'Documents you own and when each is next due for review.' },
  library: { label: 'Library',      subtitle: 'The current effective version of every approved document.' },
  all:     { label: 'All documents', subtitle: 'Every document and version, in any status.' },
};

// ── Main Page ──────────────────────────────────────────────────────────────
const DmsPage = () => {
  const [params, setParams] = useSearchParams();
  const [overview, setOverview] = useState(null);

  // ── List state ──────────────────────────────────────────────────────────
  const [rows,        setRows]        = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [overviewReady, setOverviewReady] = useState(false);
  const [error,       setError]       = useState(null);
  const [totalCount,  setTotalCount]  = useState(0);
  const [page,        setPage]        = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [search,         setSearch]         = useState('');
  const [statusFilter,   setStatusFilter]   = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [includeDisabled, setIncludeDisabled] = useState(false);

  const [uploadOpen,  setUploadOpen]  = useState(false);
  const [drawerDocId, setDrawerDocId] = useState(null);
  const [drawerOpen,  setDrawerOpen]  = useState(false);
  const [dlBusy, setDlBusy] = useState({});
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });
  const showToast = (message, severity = 'success') => setToast({ open: true, message, severity });

  const fetchOverview = useCallback(() => {
    getDmsOverviewApi().then(({ data }) => setOverview(data?.data || null)).catch(() => setOverview(null))
      .finally(() => setOverviewReady(true));
  }, []);
  useEffect(() => { fetchOverview(); }, [fetchOverview]);

  // Views this person can use; document control lands on the desk,
  // everyone else on the library.
  const canManage = !!overview?.canManage;
  const visible = useMemo(() => {
    if (!overview) return ['library'];
    return [
      canManage && 'desk',
      (overview.myDocuments || []).length > 0 && 'mine',
      'library',
      canManage && 'all',
    ].filter(Boolean);
  }, [overview, canManage]);
  const requested = params.get('view');
  const view = visible.includes(requested) ? requested : visible[0];
  const setView = (v) => { setParams(v === visible[0] ? {} : { view: v }, { replace: true }); setPage(0); };
  const isTable = view === 'library' || view === 'all';

  // ── Fetch documents for the table views ─────────────────────────────────
  const fetchDocs = useCallback(async () => {
    if (!isTable) return;
    setLoading(true); setError(null);
    try {
      const status = view === 'library' ? 'EFFECTIVE' : statusFilter;
      const { data } = await getDocumentsApi({
        page, size: rowsPerPage,
        ...(search && { search }), ...(status && { status }), ...(categoryFilter && { category: categoryFilter }),
      });
      const payload = data?.data;
      const items = (payload?.content ?? (Array.isArray(payload) ? payload : [])).map(normDoc);
      setRows(includeDisabled ? items : items.filter((d) => !d.disabled));
      setTotalCount(payload?.totalElements ?? items.length);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [isTable, view, page, rowsPerPage, search, statusFilter, categoryFilter, includeDisabled]);
  useEffect(() => { fetchDocs(); }, [fetchDocs]);
  const refreshAll = () => { fetchOverview(); fetchDocs(); };

  // ── Download ─────────────────────────────────────────────────────────────
  const handleDownload = async (row) => {
    setDlBusy((p) => ({ ...p, [row.id]: true }));
    try {
      const res   = await downloadDocumentApi(row.id);
      const s3Url = res.headers?.['x-download-url'];
      if (s3Url) {
        window.open(s3Url, '_blank');
        const logId = res.headers?.['x-download-log-id'];
        if (row.isControlled && logId) await acknowledgeDocumentApi(logId).catch(() => {});
      } else {
        triggerBlobDownload(res.data, row.fileName || `${row.documentNumber || row.docNumber}-v${row.version}.pdf`);
      }
    } catch (_) {
      showToast('Download failed.', 'error');
    } finally {
      setDlBusy((p) => ({ ...p, [row.id]: false }));
    }
  };
  const openDoc = (id) => { setDrawerDocId(id); setDrawerOpen(true); };

  // ── Columns ──────────────────────────────────────────────────────────────
  const docCell = (r) => (
    <Box sx={{ minWidth: 0, opacity: r.disabled ? 0.55 : 1 }}>
      <Typography variant="body2" fontWeight={600} sx={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={r.title}>{r.title}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" noWrap>
        <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }}>{r.documentNumber}</Box>
        {r.disabled && ' · Disabled'}
      </Typography>
    </Box>
  );
  const downloadCell = (r) => (
    <Tooltip title="Download">
      <span>
        <IconButton size="small" color="primary" disabled={!!dlBusy[r.id] || ['OBSOLETE', 'SUPERSEDED', 'WITHDRAWN'].includes(r.status)}
                    onClick={(e) => { e.stopPropagation(); handleDownload(r); }} aria-label={`Download ${r.title}`}>
          <DownloadIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
  const libraryColumns = [
    { field: 'title', headerName: 'Document', minWidth: 300, renderCell: docCell },
    { field: 'category', headerName: 'Type', minWidth: 120,
      renderCell: (r) => <Typography variant="body2">{categoryLabel(r.category)}</Typography> },
    { field: 'version', headerName: 'Version', minWidth: 70,
      renderCell: (r) => <Typography variant="body2">v{r.version}</Typography> },
    { field: 'department', headerName: 'Department', minWidth: 130 },
    { field: 'effectiveDate', headerName: 'Effective since', minWidth: 120,
      renderCell: (r) => <Typography variant="body2" noWrap>{fmtDocDate(r.effectiveDate)}</Typography> },
    { field: 'actions', headerName: '', minWidth: 60, align: 'right', renderCell: downloadCell },
  ];
  const allColumns = [
    { field: 'title', headerName: 'Document', minWidth: 280, renderCell: docCell },
    { field: 'status', headerName: 'Status', minWidth: 110, renderCell: (r) => <StatusChip status={r.status} /> },
    { field: 'category', headerName: 'Type', minWidth: 110,
      renderCell: (r) => <Typography variant="body2">{categoryLabel(r.category)}</Typography> },
    { field: 'version', headerName: 'Ver.', minWidth: 60,
      renderCell: (r) => <Typography variant="body2">v{r.version}</Typography> },
    { field: 'owner', headerName: 'Owner', minWidth: 130,
      renderCell: (r) => <Typography variant="body2" noWrap>{r.owner}</Typography> },
    { field: 'reviewDate', headerName: 'Next review', minWidth: 120,
      renderCell: (r) => (r.status === 'EFFECTIVE' && r.reviewDate
        ? <ReviewCell date={r.reviewDate} daysLeft={daysTo(r.reviewDate)} />
        : <Typography variant="body2" color="text.disabled">—</Typography>) },
    { field: 'fileSize', headerName: 'Size', minWidth: 70,
      renderCell: (r) => <Typography variant="body2" color="text.secondary" noWrap>{r.fileSize}</Typography> },
    { field: 'actions', headerName: '', minWidth: 60, align: 'right', renderCell: downloadCell },
  ];

  const subtitle = VIEWS[view]?.subtitle;
  const reviewDueMine = overview?.myReviewDueCount || 0;

  // Until the overview answers we don't know which views this person gets
  // (desk vs library), so show the page's shape instead of a view that
  // would jump.
  if (!overviewReady) {
    return (
      <Box>
        <PageHeader title="Documents" breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Documents' }]} />
        <PageSkeleton text="Loading documents…" kpis={4} cols={6} header={false} />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Documents"
        subtitle={subtitle}
        breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Documents' }]}
        action={canManage && (
          <Button variant="contained" startIcon={<UploadIcon />} onClick={() => setUploadOpen(true)}>Upload document</Button>
        )}
      />

      {visible.length > 1 && (
        <Box sx={{ mb: 2.5 }}>
          <Segmented ariaLabel="Documents view" value={view} onChange={setView}
                     options={visible.map((v) => ({
                       value: v, label: VIEWS[v].label,
                       count: v === 'desk' ? (overview?.awaitingMyReview || []).length + (overview?.toPublish || []).length
                            : v === 'mine' ? (reviewDueMine || undefined)
                            : undefined,
                       tone: v === 'mine' ? 'alert' : undefined,
                     }))} />
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {view === 'desk' && overview && (
        <ControlDesk o={overview} onOpen={openDoc} onShowAll={() => setView('all')} />
      )}
      {view === 'mine' && overview && <MyDocuments o={overview} onOpen={openDoc} />}

      {view === 'library' && (
        <RecentlyEffective list={overview?.recentlyEffective} onOpen={openDoc}
                           onDownload={(d) => handleDownload({ ...d, documentNumber: d.docNumber, isControlled: true })} />
      )}

      {isTable && (
        <Card sx={{ overflow: 'hidden' }}>
          <Box sx={{ px: 2, pt: 2, pb: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5,
                     borderBottom: '1px solid', borderColor: UI.hairline }}>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                placeholder={view === 'library' ? 'Search by title or document number…' : 'Search documents…'}
                size="small" value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                sx={{ width: { xs: '100%', sm: 340 } }}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
              />
              {view === 'all' && (
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>Status</InputLabel>
                  <Select label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value="">All statuses</MenuItem>
                    {Object.keys(STATUS_META).map((s) => <MenuItem key={s} value={s}>{STATUS_META[s].label}</MenuItem>)}
                  </Select>
                </FormControl>
              )}
              {view === 'all' && (
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>Type</InputLabel>
                  <Select label="Type" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(0); }}>
                    <MenuItem value="">All types</MenuItem>
                    {DOC_CATEGORIES.map((c) => <MenuItem key={c.value} value={c.value}>{categoryLabel(c.value)}</MenuItem>)}
                  </Select>
                </FormControl>
              )}
              {view === 'all' && (
                <FormControlLabel
                  control={<Switch size="small" checked={includeDisabled} onChange={(e) => { setIncludeDisabled(e.target.checked); setPage(0); }} />}
                  label={<Typography variant="body2" color="text.secondary">Show disabled</Typography>} />
              )}
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" color="text.secondary">{totalCount} document{totalCount === 1 ? '' : 's'}</Typography>
              <Tooltip title="Refresh">
                <IconButton onClick={refreshAll} disabled={loading} aria-label="Refresh"><RefreshIcon /></IconButton>
              </Tooltip>
            </Box>
            {view === 'library' && (
              <CategoryChips counts={overview?.effectiveByCategory} total={overview?.effectiveCount}
                             value={categoryFilter} onChange={(c) => { setCategoryFilter(c); setPage(0); }} />
            )}
          </Box>
          <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
            <DataTable
              columns={view === 'library' ? libraryColumns : allColumns}
              rows={rows}
              loading={loading}
              totalCount={totalCount}
              page={page}
              rowsPerPage={rowsPerPage}
              onPageChange={(_, p) => setPage(p)}
              onRowsPerPageChange={(e) => { setRowsPerPage(+e.target.value); setPage(0); }}
              onRowClick={(r) => openDoc(r.id)}
              getRowSx={(r) => (view === 'all' && r.status === 'EFFECTIVE' && r.reviewDate && daysTo(r.reviewDate) < 0
                ? { boxShadow: `inset 3px 0 0 ${UI.critical}` } : {})}
              emptyContent={
                <EmptyState icon={<DocIcon />}
                  title={search || categoryFilter || statusFilter ? 'No matching documents' : 'No documents yet'}
                  text={search || categoryFilter || statusFilter ? 'Try a different search or clear the filters.'
                    : canManage ? 'Use “Upload document” to add the first one.' : 'Approved documents will appear here.'} />
              }
            />
          </Box>
        </Card>
      )}

      <UploadDocumentDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          setUploadOpen(false);
          showToast('Document uploaded as a draft.');
          refreshAll();
        }}
      />

      <DocumentDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        docId={drawerDocId}
        canManage={canManage}
        canApprove={!!overview?.canApprove}
        onUpdated={() => { showToast('Document updated.'); refreshAll(); }}
      />

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast((t) => ({ ...t, open: false }))}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast((t) => ({ ...t, open: false }))} sx={{ width: '100%' }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default DmsPage;
