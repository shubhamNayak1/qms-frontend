import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, TextField, InputAdornment, IconButton, Tooltip, Typography, Alert,
  MenuItem, Select, FormControl, FormControlLabel, Checkbox, InputLabel, Snackbar,
} from '@mui/material';
import {
  Search as SearchIcon, Refresh as RefreshIcon, CloudUpload as UploadIcon, EditNote as WriteIcon,
  Download as DownloadIcon, Description as DocIcon,
} from '@mui/icons-material';
import PageHeader           from '../../components/PageHeader';
import DataTable            from '../../components/DataTable';
import { Segmented, EmptyState, UI, PageSkeleton } from '../../components/ui';
import { ROUTES }           from '../../utils/constants';
import apiClient            from '../../api/axios';
import {
  getDocumentsApi, downloadDocumentApi, saveDocumentDownload,
} from '../../api/dmsApi';
import UploadDocumentDialog from './UploadDocumentDialog';
import ChangesPanel from './ChangesPanel';
import PlacesPanel from './PlacesPanel';
import { OwnerlessDialog } from './ChangeViews';
import ImportDialog from './ImportDialog';
import SavedSearches from './SavedSearches';
import DocumentFilters, { filterParams, NO_FILTERS } from './DocumentFilters';
import { useDocTypes } from './docTypes';
import DocumentDetailDrawer from './DocumentDetailDrawer';
import ReadConfirmDialog from './ReadConfirmDialog';
import CopiesPanel from './CopiesPanel';
import { blobErrorMessage } from '../../utils/helpers';
import {
  ControlDesk, ToRead, MyDocuments, CategoryChips, RecentlyEffective, StatusChip, STATUS_META,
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
  scheduled:      !!d.scheduled,
  isControlled:   !!d.isControlled,
  owner:          d.ownerName || '—',
  department:     d.department || '—',
  effectiveDate:  d.effectiveDate,
  reviewDate:     d.reviewDate,
  updatedAt:      d.updatedAt || d.createdAt,
  fileSize:       d.fileSizeHuman || '—',
  fileName:       d.originalFilename,
  downloads:      d.downloadCount ?? 0,
  downloadOff:    !!d.downloadOff,
});

const VIEWS = {
  desk:    { label: 'Control desk', subtitle: 'Approvals, publishing and periodic reviews across the document set.' },
  mine:    { label: 'My documents', subtitle: 'Documents you own and when each is next due for review.' },
  library: { label: 'Library',      subtitle: 'The current effective version of every approved document.' },
  copies:  { label: 'Copies',       subtitle: 'Numbered copies: who keeps them and what became of them.' },
  places:  { label: 'Places',       subtitle: 'Rooms, lines and equipment with the documents used there.' },
  changes: { label: 'Changes',      subtitle: 'Requests to create, change or retire a document.' },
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
  const [filters, setFilters] = useState(NO_FILTERS);
  const [inText, setInText] = useState(false);          // look inside the files too
  const [favourites, setFavourites] = useState(false);  // only mine
  const [importOpen, setImportOpen] = useState(false);
  const types = useDocTypes();

  const [uploadOpen,  setUploadOpen]  = useState(false);   // 'file' or 'write'
  const [drawerDocId, setDrawerDocId] = useState(null);
  const [drawerOpen,  setDrawerOpen]  = useState(false);
  const [dlBusy, setDlBusy] = useState({});
  const [reading, setReading] = useState(null);   // download to confirm as read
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
      'copies',
      (overview.canAskForChange || overview.changesToDo > 0) && 'changes',
      (overview.canManagePlaces || overview.places > 0) && 'places',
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
        ...(search && { search }), ...(search && inText && { inText }), ...(favourites && { favourites }), ...(status && { status }), ...(categoryFilter && { category: categoryFilter }),
        ...filterParams(filters, view),
      });
      const payload = data?.data;
      const items = (payload?.content ?? (Array.isArray(payload) ? payload : [])).map(normDoc);
      setRows(items);
      setTotalCount(payload?.totalElements ?? items.length);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [isTable, view, page, rowsPerPage, search, statusFilter, categoryFilter, filters, inText, favourites]);
  useEffect(() => { fetchDocs(); }, [fetchDocs]);
  const narrowed = !!(search || categoryFilter || statusFilter || favourites || Object.keys(filterParams(filters, view)).length);
  const chooseSearch = (q) => {
    setSearch(q.search || ''); setInText(!!q.inText); setFavourites(!!q.favourites); setStatusFilter(q.status || ''); setCategoryFilter(q.category || '');
    setFilters({ ...NO_FILTERS, ...q.filters });
    if (visible.includes(q.view)) setView(q.view);
    setPage(0);
  };
  const refreshAll = () => { fetchOverview(); fetchDocs(); };

  // ── Download ─────────────────────────────────────────────────────────────
  const handleDownload = async (row) => {
    setDlBusy((p) => ({ ...p, [row.id]: true }));
    try {
      const res = await downloadDocumentApi(row.id);
      saveDocumentDownload(res,
        row.fileName || `${row.documentNumber || row.docNumber}-v${row.version}.pdf`);
      const logId = res.headers?.['x-download-log-id'];
      if (logId) setReading({ logId, ref: `${row.documentNumber || row.docNumber} v${row.version}`, title: row.title });
    } catch (err) {
      showToast(await blobErrorMessage(err, 'Download failed.'), 'error');
    } finally {
      setDlBusy((p) => ({ ...p, [row.id]: false }));
    }
  };
  const openDoc = useCallback((id) => { setDrawerDocId(id); setDrawerOpen(true); }, []);
  // Links from the bell, search and emails: /dms?doc=12. The N shortcut: /dms?new=1.
  const openChange = (id) => setParams(id ? { view: 'changes', change: id } : { view: 'changes' }, { replace: true });
  const [ownerless, setOwnerless] = useState(false);
  const linkedDoc = params.get('doc');
  const wantsNew = params.get('new');
  const dropParam = (key) => setParams((p) => { p.delete(key); if (key === 'doc') p.delete('tab'); return p; }, { replace: true });
  const closeDoc = () => { setDrawerOpen(false); if (linkedDoc) dropParam('doc'); };
  useEffect(() => { if (linkedDoc) openDoc(Number(linkedDoc)); }, [linkedDoc, openDoc]);
  useEffect(() => {
    if (!wantsNew || !overviewReady) return;
    if (overview?.canUpload) setUploadOpen('file');
    dropParam('new');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew, overviewReady]);

  // ── Columns ──────────────────────────────────────────────────────────────
  const docCell = (r) => (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" fontWeight={600} sx={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={r.title}>{r.title}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" noWrap>
        <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }}>{r.documentNumber}</Box>
      </Typography>
    </Box>
  );
  const downloadCell = (r) => overview?.canDownload && !r.downloadOff && (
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
    { field: 'status', headerName: 'Status', minWidth: 110, renderCell: (r) => <StatusChip status={r.scheduled ? 'SCHEDULED' : r.status} /> },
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
        action={overview?.canUpload && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined" onClick={() => setImportOpen(true)}>Import list</Button>
            <Button variant="outlined" startIcon={<WriteIcon />} onClick={() => setUploadOpen('write')}>Write document</Button>
            <Button variant="contained" startIcon={<UploadIcon />} onClick={() => setUploadOpen('file')}>Upload document</Button>
          </Box>
        )}
      />

      {visible.length > 1 && (
        <Box sx={{ mb: 2.5 }}>
          <Segmented ariaLabel="Documents view" value={view} onChange={setView}
                     options={visible.map((v) => ({
                       value: v, label: VIEWS[v].label,
                       count: v === 'desk' ? (overview?.awaitingMyReview || []).length + (overview?.toPublish || []).length
                            : v === 'mine' ? (reviewDueMine || undefined)
                            : v === 'copies' ? (overview?.myCopiesToDo || undefined)
                            : v === 'changes' ? (overview?.changesToDo || undefined)
                            : undefined,
                       tone: ['mine', 'copies', 'changes'].includes(v) ? 'alert' : undefined,
                     }))} />
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {['desk', 'mine', 'library'].includes(view) && <ToRead list={overview?.toRead} onOpen={openDoc} />}
      {view === 'desk' && overview?.withoutOwner > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => setOwnerless(true)}>Choose owner</Button>}>
          {overview.withoutOwner === 1 ? '1 document has' : `${overview.withoutOwner} documents have`} no active owner.
        </Alert>
      )}
      {view === 'desk' && overview && (
        <ControlDesk o={overview} onOpen={openDoc} onShowAll={() => setView('all')} />
      )}
      {view === 'mine' && overview && <MyDocuments o={overview} onOpen={openDoc} />}

      {view === 'library' && (
        <RecentlyEffective list={overview?.recentlyEffective} onOpen={openDoc}
                           onDownload={overview?.canDownload && ((d) => handleDownload({ ...d, documentNumber: d.docNumber }))} />
      )}

      {view === 'copies' && (
        <CopiesPanel register={!!overview?.copyRegister} canIssue={!!overview?.canIssueCopies} onOpenDoc={openDoc}
                     onChanged={(text) => { showToast(text); fetchOverview(); }} />
      )}

      {view === 'places' && <PlacesPanel canEdit={!!overview?.canManagePlaces} onOpenDoc={openDoc} onChanged={(text) => { showToast(text); fetchOverview(); }} />}

      {view === 'changes' && (
        <ChangesPanel toDo={overview?.changesToDo || 0} canAsk={!!overview?.canAskForChange} seesNumbers={!!overview?.seesNumbers} canReserve={!!overview?.canReserveNumbers}
                      changeId={params.get('change') ? Number(params.get('change')) : null} onChoose={openChange}
                      onOpenDoc={(id) => { openChange(null); openDoc(id); }} onChanged={(text) => { showToast(text); fetchOverview(); }} />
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
                    {Object.keys(STATUS_META).filter((s) => s !== 'SCHEDULED').map((s) => <MenuItem key={s} value={s}>{STATUS_META[s].label}</MenuItem>)}
                  </Select>
                </FormControl>
              )}
              {view === 'all' && (
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>Type</InputLabel>
                  <Select label="Type" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(0); }}>
                    <MenuItem value="">All types</MenuItem>
                    {types.map((t) => <MenuItem key={t.code} value={t.code}>{t.name}</MenuItem>)}
                  </Select>
                </FormControl>
              )}
              <DocumentFilters value={filters} view={view} canChooseOwner={!!overview?.canSearchByOwner} canSeeCopies={!!overview?.copyRegister}
                               onChange={(f) => { setFilters(f); setPage(0); }} />
              <SavedSearches current={narrowed ? { view, search, inText, favourites, status: statusFilter, category: categoryFilter, filters } : null} onChoose={chooseSearch} />
            </Box>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mt: -0.5 }}>
              <FormControlLabel control={<Checkbox size="small" checked={inText} onChange={(e) => { setInText(e.target.checked); setPage(0); }} />} label={<Typography variant="body2">Also look inside the files</Typography>} />
              <FormControlLabel control={<Checkbox size="small" checked={favourites} onChange={(e) => { setFavourites(e.target.checked); setPage(0); }} />} label={<Typography variant="body2">Only my favourites</Typography>} />
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" color="text.secondary">{totalCount} document{totalCount === 1 ? '' : 's'}</Typography>
              <Tooltip title="Refresh">
                <span><IconButton onClick={refreshAll} disabled={loading} aria-label="Refresh"><RefreshIcon /></IconButton></span>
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
                  title={narrowed ? 'No matching documents' : 'No documents yet'}
                  text={narrowed ? 'Try a different search or clear the filters.'
                    : overview?.canUpload ? 'Use “Upload document” to add the first one.' : 'Approved documents will appear here.'} />
              }
            />
          </Box>
        </Card>
      )}

      <UploadDocumentDialog
        open={!!uploadOpen}
        write={uploadOpen === 'write'}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          setUploadOpen(false);
          showToast('Document saved as a draft.');
          refreshAll();
        }}
      />

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={(text) => { showToast(text); refreshAll(); }} />

      <DocumentDetailDrawer
        open={drawerOpen}
        onClose={closeDoc}
        docId={drawerDocId}
        startTab={linkedDoc && Number(linkedDoc) === drawerDocId ? params.get('tab') : null}
        onOpenDoc={openDoc}
        onOpenChange={(id) => { setDrawerOpen(false); openChange(id); }}
        onUpdated={(text) => { showToast(text || 'Document updated.'); refreshAll(); }}
      />

      <OwnerlessDialog open={ownerless} onClose={() => setOwnerless(false)} onDone={(text) => { showToast(text); refreshAll(); }} />

      <ReadConfirmDialog reading={reading} onClose={() => setReading(null)}
                         onConfirmed={() => showToast('Reading confirmed.')} />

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
