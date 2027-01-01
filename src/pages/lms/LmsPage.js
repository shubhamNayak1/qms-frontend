import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box, Button, Chip, TextField, InputAdornment,
  IconButton, Tooltip, Card, Typography,
  LinearProgress, Stack, MenuItem, Select,
  FormControl, InputLabel, FormControlLabel, Switch,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, Refresh as RefreshIcon,
  OpenInNew as OpenIcon, PersonAdd as EnrollIcon,
  Assignment as ComplianceIcon, Quiz as QuizIcon,
  Download as DownloadIcon, EventBusy as CancelIcon, HowToReg as WaiveIcon, Block as RevokeIcon,
  RecordVoiceOver as CoachIcon, PictureAsPdf as PdfIcon,
} from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import DataTable from '../../components/DataTable';
import ErrorAlert from '../../components/ErrorAlert';
import { formatDate } from '../../utils/helpers';
import { ROUTES } from '../../utils/constants';
import {
  getProgramsApi, getEnrollmentsApi, getLmsComplianceDashboardApi,
  getCertificatesApi, exportLmsComplianceCsvApi,
  getPlanRightsApi, getChecksApi, askPracticalCheckApi, downloadTrainingRecordApi,
  getMyEnrollmentsApi, getCertificatesByUserApi, getExamsToMarkApi, downloadCertificateApi,
} from '../../api/lmsApi';
import { getTeamTrainingApi } from '../../api/dashboardTileApi';
import { useAuth } from '../../store/AuthContext';
import { Segmented, EmptyState, DueCell, UI, PageSkeleton } from '../../components/ui';
import { MyTrainingView, TeamTrainingView, ComplianceOverview, dueMeta } from './LmsViews';
import {
  PROGRAM_STATUS_COLORS, PROGRAM_STATUS_LABELS,
  ENROLLMENT_STATUS_COLORS, ENROLLMENT_STATUS_LABELS,
  TRAINING_TYPE_COLORS, TRAINING_TYPE_LABELS, CERT_STATUS_COLORS,
} from './lmsConstants';
import CreateProgramDialog from './CreateProgramDialog';
import ProgramDetailDrawer from './ProgramDetailDrawer';
import EnrollDialog        from './EnrollDialog';
import ComplianceDialog    from './ComplianceDialog';
import ExamDialog          from './ExamDialog';
import StudyDialog         from './StudyDialog';
import TrainingDecisionDialog from './TrainingDecisionDialog';
import ExamMarking         from './ExamMarking';
import CalendarView        from './CalendarView';
import PlanningView        from './PlanningView';
import CoachingDialog      from './CoachingDialog';
import ChecksView          from './ChecksView';
import EarlierView         from './EarlierView';
import { downloadBlob } from '../../api/qmsReportsApi';

// ── Tab routing ───────────────────────────────────────────────────────────────
// Views, in the order shown. `need` says who sees the view: everyone,
// department HODs, or training / QA managers (who may list all enrollments).
// `table` maps the admin views onto the list fetch below.
const VIEWS = [
  { key: 'my',           label: 'My training',  path: ROUTES.LMS_MY,           need: 'all' },
  { key: 'team',         label: 'My team',      path: ROUTES.LMS_TEAM,         need: 'hod' },
  { key: 'checks',       label: 'Checks',       path: ROUTES.LMS_CHECKS,       need: 'checker' },
  { key: 'compliance',   label: 'Compliance',   path: ROUTES.LMS_COMPLIANCE,   need: 'manager', table: 2 },
  { key: 'programs',     label: 'Programs',     path: ROUTES.LMS_PROGRAMS,     need: 'all',     table: 0 },
  { key: 'enrollments',  label: 'Assignments',  path: ROUTES.LMS_ENROLLMENTS,  need: 'manager', table: 1 },
  { key: 'marking',      label: 'Exams to mark', path: ROUTES.LMS_MARKING,     need: 'manager' },
  { key: 'certificates', label: 'Certificates', path: ROUTES.LMS_CERTIFICATES, need: 'manager', table: 3 },
  { key: 'calendar',     label: 'Calendar',     path: ROUTES.LMS_CALENDAR,     need: 'all' },
  { key: 'earlier',      label: 'Earlier and outside', path: ROUTES.LMS_EARLIER, need: 'all' },
  { key: 'planning',     label: 'Planning',     path: ROUTES.LMS_PLANNING,     need: 'planner' },
];
const pathToView = (pathname) =>
  VIEWS.find((v) => pathname === v.path || pathname.startsWith(v.path + '/')) || VIEWS[0];

// ── Status chips ──────────────────────────────────────────────────────────────
const ProgramStatusChip = ({ status }) => (
  <Chip size="small"
    label={PROGRAM_STATUS_LABELS[status] || status?.replace(/_/g, ' ') || '—'}
    color={PROGRAM_STATUS_COLORS[status] || 'default'} />
);

const EnrollmentStatusChip = ({ status }) => (
  <Chip size="small"
    label={ENROLLMENT_STATUS_LABELS[status] || status?.replace(/_/g, ' ') || '—'}
    color={ENROLLMENT_STATUS_COLORS[status] || 'default'} />
);

// ── Normalizers ───────────────────────────────────────────────────────────────
const normProgram = (p) => ({
  id:           p.id,
  code:         p.code || `PRG-${p.id}`,
  title:        p.title,
  trainingType: p.trainingType,
  trainingSubType: p.trainingSubType,
  category:     p.category || '—',
  department:   (p.departments || p.department || '—').split(',').map((x) => x.trim()).join(', '),
  status:       p.status,
  isMandatory:  p.isMandatory,
  examEnabled:  p.examEnabled,
  disabled:     p.disabled || false,
  totalEnrollments:    p.totalEnrollments ?? 0,
  completedEnrollments:p.completedEnrollments ?? 0,
  complianceRate:      p.complianceRate ?? 0,
  createdAt:    p.createdAt,
});

const normEnrollment = (e) => ({
  id:               e.id,
  userId:           e.userId,
  userName:         e.userName || '—',
  userDept:         e.userDepartment || '—',
  programCode:      e.programCode || '—',
  programTitle:     e.programTitle || '—',
  trainingType:     e.trainingType || e.programTrainingType || '',
  status:           e.status,
  progress:         e.progressPercent ?? 0,
  dueDate:          e.dueDate,
  overdue:          e.overdue ?? false,
  completedAt:      e.completedAt,
  lastScore:        e.lastScore,
  maxAttempts:      e.maxAttempts,
  attemptsUsed:     e.attemptsUsed,
  coachingOpen:     e.coachingOpen,
  examPassed:       e.examPassed,
  examEnabled:      e.examEnabled || e.programExamEnabled || false,
  note:             e.status === 'CANCELLED' ? [e.cancelReason, e.cancelledByName].filter(Boolean).join(' · ')
                  : e.status === 'WAIVED' ? [e.waiverReason, e.waivedByName].filter(Boolean).join(' · ')
                  : e.assignmentReason,
});

const normCert = (c) => ({
  id:                c.id,
  certificateNumber: c.certificateNumber,
  userName:          c.userName || '—',
  programCode:       c.programCode || '—',
  programTitle:      c.programTitle || '—',
  issuedDate:        c.issuedDate,
  expiryDate:        c.expiryDate,
  status:            c.status,
  scoreAchieved:     c.scoreAchieved,
  expired:           c.expired,
});

// ── Main Page ─────────────────────────────────────────────────────────────────
const LmsPage = () => {
  const location = useLocation();
  const navigate  = useNavigate();

  const { user, isOversight } = useAuth();
  const view = useMemo(() => pathToView(location.pathname), [location.pathname]);
  // Admin-table index for the list fetch; -1 for the personal / team views.
  const tab = view.table ?? -1;

  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);
  const [search,       setSearch]       = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page,         setPage]         = useState(0);
  const [rowsPerPage,  setRowsPerPage]  = useState(20);
  const [totalCount,   setTotalCount]   = useState(0);

  const [programRows,    setProgramRows]    = useState([]);
  const [enrollmentRows, setEnrollmentRows] = useState([]);
  const [certRows,       setCertRows]       = useState([]);

  const [dash,        setDash]        = useState(null);
  const [canManage, setCanManage] = useState(null);   // null until the dashboard call answers
  const [team, setTeam] = useState(null);
  const [mine, setMine] = useState(null);
  const [myCerts, setMyCerts] = useState([]);
  const [pendingCount, setPendingCount] = useState(null);
  const [toMark, setToMark] = useState(null);
  const [canPlan, setCanPlan] = useState(null);
  const [checks, setChecks] = useState(null);       // trainings that wait for a check by me
  const [coaching, setCoaching] = useState(null);   // the assignment

  const [includeDisabled, setIncludeDisabled] = useState(false);
  const [createOpen, setCreateOpen]  = useState(false);
  const [detailOpen, setDetailOpen]  = useState(false);
  const [detailId,   setDetailId]    = useState(null);
  const [enrollOpen, setEnrollOpen]  = useState(false);
  const [enrollProgram, setEnrollProgram] = useState(null);

  const [complianceOpen,       setComplianceOpen]       = useState(false);
  const [complianceEnrollId,   setComplianceEnrollId]   = useState(null);
  const [decision,             setDecision]             = useState({});     // { kind, row }
  const [studying,             setStudying]             = useState(null);   // enrollment id
  const [examOpen,             setExamOpen]             = useState(false);
  const [examEnrollment,       setExamEnrollment]       = useState(null);

  // Redirect bare /lms → /lms/programs
  useEffect(() => {
    if (location.pathname === ROUTES.LMS || location.pathname === ROUTES.LMS + '/') {
      navigate(ROUTES.LMS_MY, { replace: true });
    }
  }, [location.pathname, navigate]);

  // Manager-only tables wait until we know the user may see them, so an old
  // bookmark doesn't flash "Access denied" before redirecting to My training.
  const tableAllowed = tab >= 0 && (view.need !== 'manager' || canManage === true);
  const fetchTab = useCallback(async () => {
    if (!tableAllowed) return;
    setLoading(true); setError(null);
    const params = { search: search || undefined, status: statusFilter || undefined, page, size: rowsPerPage };
    try {
      if (tab === 0) {
        const { data } = await getProgramsApi(params);
        const payload = data?.data;
        const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
        const normalized = items.map(normProgram);
        setProgramRows(includeDisabled ? normalized : normalized.filter((p) => !p.disabled));
        setTotalCount(payload?.totalElements ?? items.length);
      } else if (tab === 1) {
        const { data } = await getEnrollmentsApi(params);
        const payload = data?.data;
        const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
        setEnrollmentRows(items.map(normEnrollment));
        setTotalCount(payload?.totalElements ?? items.length);
      } else if (tab === 2) {
        // Compliance — pending enrollments (PENDING_REVIEW, PENDING_HR_REVIEW, PENDING_QA_APPROVAL)
        const pendingParams = {
          ...params,
          status: statusFilter || undefined,
        };
        const { data } = await getEnrollmentsApi({
          ...pendingParams,
          status: statusFilter || 'PENDING_REVIEW',
        });
        const payload = data?.data;
        const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
        setEnrollmentRows(items.map(normEnrollment));
        setTotalCount(payload?.totalElements ?? items.length);
      } else if (tab === 3) {
        // Certificates
        try {
          const { data } = await getCertificatesApi(params);
          const payload = data?.data;
          const items = payload?.content ?? (Array.isArray(payload) ? payload : []);
          setCertRows(items.map(normCert));
          setTotalCount(payload?.totalElements ?? items.length);
        } catch {
          setCertRows([]);
          setTotalCount(0);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [tab, tableAllowed, search, statusFilter, page, rowsPerPage, includeDisabled]);

  useEffect(() => { fetchTab(); }, [fetchTab]);

  // Personal + team data, and whether the user may see site-wide data
  // (the compliance dashboard answers 403 for non-managers).
  const fetchPersonal = useCallback(() => {
    getMyEnrollmentsApi().then(({ data }) => { const d = data?.data; setMine(Array.isArray(d) ? d : d?.content || []); }).catch(() => setMine([]));
    if (user?.id) getCertificatesByUserApi(user.id).then(({ data }) => { const d = data?.data; setMyCerts(Array.isArray(d) ? d : d?.content || []); }).catch(() => setMyCerts([]));
    getTeamTrainingApi().then(({ data }) => setTeam(data?.data || { isHod: false })).catch(() => setTeam({ isHod: false }));
    getPlanRightsApi().then(({ data }) => setCanPlan(!!data?.data?.plan)).catch(() => setCanPlan(false));
    getChecksApi().then(({ data }) => setChecks(data?.data || [])).catch(() => setChecks([]));
    if (!isOversight) { setDash(null); setCanManage(false); return; }
    getLmsComplianceDashboardApi()
      .then(({ data }) => {
        setDash(data?.data || null); setCanManage(true);
        getEnrollmentsApi({ status: 'PENDING_REVIEW', page: 0, size: 1 })
          .then(({ data: d }) => setPendingCount(d?.data?.totalElements ?? null)).catch(() => {});
        getExamsToMarkApi().then(({ data: d }) => setToMark((d?.data || []).length)).catch(() => setToMark(null));
      })
      .catch(() => { setDash(null); setCanManage(false); });
  }, [user?.id, isOversight]);
  useEffect(() => { fetchPersonal(); }, [fetchPersonal]);
  const refreshAll = () => { fetchPersonal(); fetchTab(); };

  const visibleViews = VIEWS.filter((v) => v.need === 'all'
    || (v.need === 'hod' && team?.isHod)
    || (v.need === 'checker' && (checks?.length > 0 || canPlan || team?.isHod))
    || (v.need === 'planner' && (canPlan || team?.isHod))
    || (v.need === 'manager' && canManage));
  // A view the user can't use (e.g. an old bookmark) falls back to My training.
  useEffect(() => {
    if (canManage === null || team === null || canPlan === null || checks === null) return;
    if (!visibleViews.some((v) => v.key === view.key)) navigate(ROUTES.LMS_MY, { replace: true });
  }, [canManage, canPlan, team, checks, view.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setError(null); }, [view.key]);

  const handleViewChange = (key) => {
    navigate(VIEWS.find((v) => v.key === key).path, { replace: true });
    setPage(0); setSearch(''); setStatusFilter('');
  };

  const openDetail = (id) => { setDetailId(id); setDetailOpen(true); };
  const openEnroll = (row) => { setEnrollProgram(row); setEnrollOpen(true); };
  const openCompliance = (enrollId) => { setComplianceEnrollId(enrollId); setComplianceOpen(true); };
  const downloadCertificate = (c) => downloadCertificateApi(c.id)
    .then((res) => downloadBlob(res, `${c.certificateNumber}.pdf`))
    .catch(() => setError('The certificate could not be downloaded.'));
  const trainingRecord = (id, name) => downloadTrainingRecordApi(id)
    .then((res) => downloadBlob(res, `Training record ${name}.pdf`))
    .catch(() => setError('The training record could not be made.'));
  const askCheck = (e) => askPracticalCheckApi(e.id).then(fetchPersonal)
    .catch((err) => { if (!err.esignCancelled) setError(err.response?.data?.message || 'That did not work. Please try again.'); });
  const openExam = (row) => { setExamEnrollment(row); setExamOpen(true); };

  // ── Program columns ──────────────────────────────────────────────────────────
  const programColumns = [
    { field: 'code',  headerName: 'Code', minWidth: 110,
      renderCell: (r) => <Typography variant="caption" fontFamily="monospace" fontWeight={700} noWrap component="div">{r.code}</Typography> },
    { field: 'title', headerName: 'Training Program', minWidth: 240 },
    { field: 'trainingType', headerName: 'Type', minWidth: 120,
      renderCell: (r) => (
        <Stack direction="row" spacing={0.5}>
          <Chip size="small" label={TRAINING_TYPE_LABELS[r.trainingType] || r.trainingType}
            color={TRAINING_TYPE_COLORS[r.trainingType] || 'default'} />
        </Stack>
      )},
    { field: 'category',  headerName: 'Category',   minWidth: 100 },
    { field: 'department',headerName: 'Dept',        minWidth: 100 },
    { field: 'isMandatory', headerName: 'Mandatory', minWidth: 90, align: 'center',
      renderCell: (r) => r.isMandatory ? <Chip label="Yes" size="small" color="warning" /> : <Typography variant="caption" color="text.disabled">No</Typography> },
    { field: 'status', headerName: 'Status', minWidth: 160, renderCell: (r) => (
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <ProgramStatusChip status={r.status} />
        {r.disabled && <Chip label="Disabled" size="small" color="default" variant="outlined" sx={{ fontSize: '0.65rem', height: 20 }} />}
      </Box>
    )},
    { field: 'complianceRate', headerName: 'Compliance', minWidth: 140,
      renderCell: (r) => {
        const pct = Math.round(r.complianceRate);
        return (
          <Box sx={{ width: '100%' }}>
            <Typography variant="caption">{pct}% ({r.completedEnrollments}/{r.totalEnrollments})</Typography>
            <LinearProgress variant="determinate" value={pct} sx={{ height: 5, borderRadius: 3, mt: 0.25 }}
              color={pct >= 80 ? 'success' : pct >= 50 ? 'warning' : 'error'} />
          </Box>
        );
      }},
    { field: 'actions', headerName: '', minWidth: 90, align: 'right',
      renderCell: (r) => (
        <Box>
          {canManage && (
            <Tooltip title="Enroll Users">
              <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); openEnroll(r); }}>
                <EnrollIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="View Details">
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); openDetail(r.id); }}>
              <OpenIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )},
  ];

  // ── Enrollment columns ───────────────────────────────────────────────────────
  const enrollmentColumns = [
    { field: 'userName',     headerName: 'Trainee',  minWidth: 150 },
    { field: 'userDept',     headerName: 'Dept',     minWidth: 110 },
    { field: 'programCode',  headerName: 'Code',     minWidth: 100,
      renderCell: (r) => <Typography variant="caption" fontFamily="monospace" noWrap component="div">{r.programCode}</Typography> },
    { field: 'programTitle', headerName: 'Program',  minWidth: 200 },
    { field: 'progress', headerName: 'Progress', minWidth: 140,
      renderCell: (r) => (
        <Box sx={{ width: '100%' }}>
          <Typography variant="caption">{r.progress}%</Typography>
          <LinearProgress variant="determinate" value={r.progress} sx={{ height: 5, borderRadius: 3, mt: 0.25 }}
            color={r.progress === 100 ? 'success' : r.progress > 0 ? 'info' : 'inherit'} />
        </Box>
      )},
    { field: 'status', headerName: 'Status', minWidth: 160, renderCell: (r) => (
      <Tooltip title={r.note || ''}><span><EnrollmentStatusChip status={r.status} /></span></Tooltip>
    ) },
    { field: 'dueDate', headerName: 'Due', minWidth: 110,
      renderCell: (r) => <DueCell meta={dueMeta(r.dueDate, r.status)} /> },
    { field: 'lastScore', headerName: 'Score', minWidth: 80, align: 'center',
      renderCell: (r) => r.lastScore != null ? `${r.lastScore.toFixed(0)}%` : '—' },
    { field: 'completedAt', headerName: 'Completed', minWidth: 110, renderCell: (r) => formatDate(r.completedAt) },
    {
      field: 'actions', headerName: '', minWidth: 100, align: 'right',
      renderCell: (r) => {
        const examReady = r.userId === user?.id && r.examEnabled && r.status === 'IN_PROGRESS' && !r.coachingOpen && !r.examPassed;   // an exam is taken by the trainee alone
        const complianceActive = ['IN_PROGRESS','PENDING_REVIEW','PENDING_HR_REVIEW','PENDING_QA_APPROVAL'].includes(r.status);
        return (
          <Box sx={{ display: 'flex', gap: 0.25 }}>
            {complianceActive && (
              <Tooltip title="Compliance Workflow">
                <IconButton size="small" color="primary" onClick={(e) => { e.stopPropagation(); openCompliance(r.id); }}>
                  <ComplianceIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {r.coachingOpen && r.userId !== user?.id && (
              <Tooltip title="Write down the one-to-one session">
                <IconButton size="small" color="warning" aria-label="Write down the one-to-one session" onClick={(e) => { e.stopPropagation(); setCoaching(r); }}>
                  <CoachIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Training record (PDF)">
              <IconButton size="small" aria-label="Training record" onClick={(e) => { e.stopPropagation(); trainingRecord(r.userId, r.userName); }}><PdfIcon fontSize="small" /></IconButton>
            </Tooltip>
            {examReady && (
              <Tooltip title="Take Online Exam">
                <IconButton size="small" color="secondary" onClick={(e) => { e.stopPropagation(); openExam(r); }}>
                  <QuizIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {r.userId !== user?.id && !['COMPLETED', 'RETRAINING', 'EXPIRED', 'WAIVED', 'CANCELLED'].includes(r.status) && (<>
              <Tooltip title="Excuse from training">
                <IconButton size="small" aria-label="Excuse from training" onClick={(e) => { e.stopPropagation(); setDecision({ kind: 'waive', row: r }); }}>
                  <WaiveIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Cancel training">
                <IconButton size="small" aria-label="Cancel training" onClick={(e) => { e.stopPropagation(); setDecision({ kind: 'cancel', row: r }); }}>
                  <CancelIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>)}
          </Box>
        );
      },
    },
  ];

  // ── Certificate columns ──────────────────────────────────────────────────────
  const certColumns = [
    { field: 'certificateNumber', headerName: 'Cert #', minWidth: 140,
      renderCell: (r) => <Typography variant="caption" fontFamily="monospace">{r.certificateNumber}</Typography> },
    { field: 'userName',     headerName: 'Employee', minWidth: 150 },
    { field: 'programCode',  headerName: 'Code',     minWidth: 100 },
    { field: 'programTitle', headerName: 'Program',  minWidth: 200 },
    { field: 'issuedDate',   headerName: 'Issued',   minWidth: 110, renderCell: (r) => formatDate(r.issuedDate) },
    { field: 'expiryDate',   headerName: 'Expires',  minWidth: 110,
      renderCell: (r) => (
        <Typography variant="caption" color={r.expired ? 'error.main' : 'text.primary'}>
          {formatDate(r.expiryDate) || '—'}
        </Typography>
      )},
    { field: 'scoreAchieved', headerName: 'Score', minWidth: 80, align: 'center',
      renderCell: (r) => r.scoreAchieved != null ? `${r.scoreAchieved.toFixed(0)}%` : '—' },
    { field: 'status', headerName: 'Status', minWidth: 100,
      renderCell: (r) => <Chip label={r.status} size="small" color={CERT_STATUS_COLORS[r.status] || 'default'} /> },
    { field: 'actions', headerName: '', minWidth: 90, align: 'right',
      renderCell: (r) => (<>
        <Tooltip title="Download certificate">
          <IconButton size="small" aria-label="Download certificate" onClick={() => downloadCertificate(r)}><DownloadIcon fontSize="small" /></IconButton>
        </Tooltip>
        {r.status === 'ACTIVE' && (
          <Tooltip title="Take certificate back">
            <IconButton size="small" aria-label="Take certificate back" onClick={() => setDecision({ kind: 'revoke', row: r })}><RevokeIcon fontSize="small" /></IconButton>
          </Tooltip>
        )}
      </>)},
  ];

  const PROGRAM_STATUS_FILTER_OPTS    = ['', 'DRAFT','UNDER_REVIEW','APPROVED','PLANNED','ACTIVE','COMPLETED','REJECTED','ARCHIVED'];
  const ENROLLMENT_STATUS_FILTER_OPTS = ['', 'ALLOCATED','IN_PROGRESS','PENDING_REVIEW','PENDING_HR_REVIEW','PENDING_QA_APPROVAL','COMPLETED','FAILED','RETRAINING','EXPIRED','WAIVED','CANCELLED'];
  const COMPLIANCE_STATUS_FILTER_OPTS = ['PENDING_REVIEW','PENDING_HR_REVIEW','PENDING_QA_APPROVAL'];

  // tab 0=Programs, 1=Enrollments, 2=Compliance (pending), 3=Certificates
  const currentColumns = [programColumns, enrollmentColumns, enrollmentColumns, certColumns][tab] || programColumns;
  const currentRows    = [programRows, enrollmentRows, enrollmentRows, certRows][tab] || [];
  const statusOpts     = tab === 0
    ? PROGRAM_STATUS_FILTER_OPTS
    : tab === 2
      ? COMPLIANCE_STATUS_FILTER_OPTS
      : ENROLLMENT_STATUS_FILTER_OPTS;
  const statusLabelMap = tab === 0 ? PROGRAM_STATUS_LABELS : ENROLLMENT_STATUS_LABELS;

  // Which views this person gets depends on three calls (manager?, HOD
  // team, own training); show the page's shape until all have answered.
  if (canManage === null || canPlan === null || team === null || mine === null || checks === null) {
    return (
      <Box>
        <PageHeader title="Training" breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Training' }]} />
        <PageSkeleton text="Loading training…" kpis={5} cols={5} header={false} />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Training"
        subtitle={view.key === 'team' ? 'How your department is keeping up with its training.'
          : view.key === 'compliance' ? 'Site-wide training compliance and where the gaps are.'
          : view.key === 'my' ? 'Training assigned to you, what is due next, and your certificates.'
          : view.key === 'checks' ? 'Trainings where you confirm that a person can do the work, or that HR and QA sign off.'
          : view.key === 'earlier' ? 'Training done elsewhere or before this system was used.'
          : view.key === 'calendar' ? 'Training sessions day by day.'
          : view.key === 'planning' ? 'Who needs which training, who may give it and where.'
          : 'Training programs, assignments and certificates.'}
        breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Training' }]}
        action={
          <>
            {view.key === 'compliance' && (
              <Button variant="outlined" startIcon={<DownloadIcon />} onClick={async () => {
                try {
                  const res = await exportLmsComplianceCsvApi({});
                  const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
                  const link = document.createElement('a');
                  link.href = url; link.download = 'training-compliance.csv'; link.click();
                  URL.revokeObjectURL(url);
                } catch { setError('Export failed.'); }
              }}>Export CSV</Button>
            )}
            {view.key === 'my' && <Button variant="outlined" startIcon={<PdfIcon />} onClick={() => trainingRecord(user.id, user.username)}>My training record</Button>}
            {view.key === 'programs' && canManage && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>New program</Button>
            )}
          </>
        }
      />

      <Box sx={{ mb: 2.5 }}>
        <Segmented ariaLabel="Training view" value={view.key} onChange={handleViewChange}
                   options={visibleViews.map((v) => ({
                     value: v.key, label: v.label,
                     count: v.key === 'my' && mine ? mine.filter((e) => !['COMPLETED', 'WAIVED', 'CANCELLED', 'EXPIRED', 'RETRAINING'].includes(e.status)).length
                          : v.key === 'compliance' && pendingCount != null ? pendingCount
                          : v.key === 'checks' && checks?.length ? checks.length
                          : v.key === 'marking' && toMark ? toMark : undefined,
                     tone: v.key === 'my' && mine?.some((e) => dueMeta(e.dueDate, e.status)?.overdue) ? 'alert' : undefined,
                   }))} />
      </Box>

      {error && <ErrorAlert message={error} onRetry={refreshAll} />}

      {view.key === 'my' && (
        <MyTrainingView enrollments={(mine || []).map((e) => ({ ...e, progress: e.progressPercent }))}
                        certificates={myCerts} onDownloadCertificate={downloadCertificate}
                        onOpenCompliance={openCompliance} onOpenExam={openExam} onOpenMaterials={setStudying} onAskCheck={askCheck} />
      )}
      {view.key === 'marking' && canManage && <ExamMarking onMarked={refreshAll} />}
      {view.key === 'team' && <TeamTrainingView data={team} onCoach={setCoaching} onRecord={(m) => trainingRecord(m.id, m.name)} />}
      {view.key === 'checks' && <ChecksView rows={checks} onOpenReview={openCompliance} onChanged={refreshAll} />}
      {view.key === 'earlier' && <EarlierView canPlan={!!canPlan} />}
      {view.key === 'calendar' && <CalendarView onOpenProgram={openDetail} />}
      {view.key === 'planning' && (canPlan || team?.isHod) && <PlanningView canPlan={canPlan} />}
      {view.key === 'compliance' && (
        <Box sx={{ mb: 2.5 }}>
          <ComplianceOverview dash={dash} pendingCount={pendingCount}
                              onShowPending={() => document.getElementById('lms-table')?.scrollIntoView({ behavior: 'smooth' })} />
        </Box>
      )}

      {tableAllowed && (
        <Card id="lms-table" sx={{ overflow: 'hidden', scrollMarginTop: 80 }}>
          <Box sx={{ px: 2, pt: 2, pb: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center',
                     borderBottom: '1px solid', borderColor: UI.hairline }}>
            {tab === 2 && (
              <Box sx={{ mr: 'auto' }}>
                <Typography variant="h6" sx={{ lineHeight: 1.2 }}>Awaiting compliance review</Typography>
                <Typography variant="caption" color="text.secondary">Completed training whose records need checking</Typography>
              </Box>
            )}
            {tab !== 2 && <Box sx={{ flex: 1 }} />}
            <TextField
              placeholder={tab === 0 ? 'Search programs…' : tab === 3 ? 'Search certificates…' : 'Search people or programs…'}
              size="small" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              sx={{ width: { xs: '100%', sm: 240 } }}
              InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            />
            {tab !== 3 && (
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel>Status</InputLabel>
                <Select value={statusFilter} label="Status"
                  onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
                  {tab !== 2 && <MenuItem value="">All statuses</MenuItem>}
                  {statusOpts.filter(Boolean).map((st) => (
                    <MenuItem key={st} value={st}>{statusLabelMap[st] || st}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
            {tab === 0 && (
              <FormControlLabel
                control={<Switch size="small" checked={includeDisabled}
                                 onChange={(e) => { setIncludeDisabled(e.target.checked); setPage(0); }} />}
                label={<Typography variant="body2" color="text.secondary">Show disabled</Typography>}
              />
            )}
            <Tooltip title="Refresh">
              <IconButton onClick={refreshAll} aria-label="Refresh"><RefreshIcon /></IconButton>
            </Tooltip>
          </Box>
          <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
            <DataTable
              columns={currentColumns}
              rows={currentRows}
              loading={loading}
              totalCount={totalCount}
              page={page}
              rowsPerPage={rowsPerPage}
              onPageChange={(_, p) => setPage(p)}
              onRowsPerPageChange={(e) => { setRowsPerPage(+e.target.value); setPage(0); }}
              onRowClick={tab === 0 ? (r) => openDetail(r.id) : undefined}
              getRowSx={(r) => (tab === 1 || tab === 2) && r.overdue ? { boxShadow: `inset 3px 0 0 ${UI.critical}` } : {}}
              emptyContent={
                <EmptyState
                  title={tab === 0 ? 'No training programs' : tab === 3 ? 'No certificates yet' : tab === 2 ? 'Nothing awaiting review' : 'No assignments found'}
                  text={search || statusFilter ? 'Try clearing the search or status filter.'
                    : tab === 0 ? (canManage ? 'Use “New program” to create the first one.' : undefined) : undefined} />
              }
            />
          </Box>
        </Card>
      )}

      {/* Create Program Dialog */}
      <CreateProgramDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => { setCreateOpen(false); fetchTab(); }}
      />

      {/* Program Detail Drawer */}
      <ProgramDetailDrawer
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        programId={detailId}
        canManage={canManage}
        onUpdated={refreshAll}
      />

      {/* Enroll Dialog */}
      <EnrollDialog
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        onEnrolled={() => { setEnrollOpen(false); fetchTab(); }}
        programId={enrollProgram?.id}
        programTitle={enrollProgram?.title}
      />

      {/* Compliance Workflow Dialog */}
      <ComplianceDialog
        open={complianceOpen}
        onClose={() => setComplianceOpen(false)}
        enrollmentId={complianceEnrollId}
        onUpdated={refreshAll}
      />

      <TrainingDecisionDialog kind={decision.kind} row={decision.row} onClose={() => setDecision({})} onDone={refreshAll} />

      <CoachingDialog row={coaching} onClose={() => setCoaching(null)} onDone={refreshAll} />

      <StudyDialog enrollmentId={studying} onClose={() => setStudying(null)} onUpdated={refreshAll} />

      {/* Online MCQ Exam Dialog */}
      <ExamDialog
        open={examOpen}
        onClose={() => setExamOpen(false)}
        enrollmentId={examEnrollment?.id}
        programTitle={examEnrollment?.programTitle}
        maxAttempts={examEnrollment?.maxAttempts}
        onCompleted={refreshAll}
      />
    </Box>
  );
};

export default LmsPage;
