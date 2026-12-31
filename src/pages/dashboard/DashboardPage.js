import React, { useEffect, useState } from 'react';
import {
  Grid, Card, CardContent, Typography, Box, Chip, Divider,
  List, ListItem, ListItemText, ListItemAvatar, Avatar, LinearProgress,
} from '@mui/material';
import {
  People as PeopleIcon, VerifiedUser as QmsIcon,
  Description as DmsIcon, School as LmsIcon,
  ManageSearch as AuditIcon, BarChart as ReportsIcon,
  Warning as WarningIcon, CheckCircle as CheckIcon,
  Assignment as AssignIcon, Folder as FolderIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import StatCard from '../../components/StatCard';
import { useAuth } from '../../store/AuthContext';
import { ROUTES } from '../../utils/constants';
import { getQmsDashboardApi, getEffectivenessStatsApi } from '../../api/qmsApi';
import { getMyHiddenTilesApi, getDashboardInsightsApi, getMyCalendarApi } from '../../api/dashboardTileApi';
import QmsInsightsSection, { DashboardHero } from './QmsInsightsSection';
import PersonalCalendar from './PersonalCalendar';
import ModuleSummary from './ModuleSummary';
import DashboardSkeleton from './DashboardSkeleton';
import { getUsersApi } from '../../api/userApi';
import { getDocumentStatsApi } from '../../api/dmsApi';
import { getLmsComplianceDashboardApi } from '../../api/lmsApi';
import { getReportsDashboardApi } from '../../api/reportsApi';
import { getAuditStatsApi } from '../../api/auditApi';

// Safe API call — returns null on any error (403, 401, network)
const safe = (fn) => fn().then((r) => r.data?.data || null).catch(() => null);

const DashboardPage = () => {
  const { user, canAccessModule, hasProduct, hasAnyPermission, hasRole, isOversight, seesQms } = useAuth();
  const navigate = useNavigate();
  const [qms, setQms] = useState(null);
  const [ecStats, setEcStats] = useState(null);
  const [users, setUsers] = useState(null);
  const [dms, setDms] = useState(null);
  const [lms, setLms] = useState(null);
  const [reports, setReports] = useState(null);
  const [auditStats, setAuditStats] = useState(null);
  const [insights, setInsights] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [department, setDepartment] = useState('');
  const [scheduleView, setScheduleView] = useState('all');
  const [hiddenTiles, setHiddenTiles] = useState([]);
  const [loading, setLoading] = useState(true);

  const hasQMS    = canAccessModule('QMS') && seesQms();
  const hasUsers  = canAccessModule('USER') && (hasRole('ADMIN') || hasAnyPermission(['USER_CREATE', 'USER_UPDATE', 'USER_DELETE', 'USER_MANAGE_ROLES']));
  const hasDMS    = canAccessModule('DMS') && hasAnyPermission(['DMS_VIEW_ALL']);
  const hasLMS    = canAccessModule('LMS') && isOversight;
  const hasReport = canAccessModule('REPORT') && isOversight && hasProduct('QMS');   // the compliance figure is about quality records
  const hasAudit  = canAccessModule('AUDIT');

  useEffect(() => {
    const calls = [
      hasQMS    ? safe(getQmsDashboardApi)          : Promise.resolve(null),
      hasUsers  ? safe(() => getUsersApi({ page: 0, size: 1 })) : Promise.resolve(null),
      hasDMS    ? safe(getDocumentStatsApi)          : Promise.resolve(null),
      hasLMS    ? safe(getLmsComplianceDashboardApi) : Promise.resolve(null),
      hasReport ? safe(getReportsDashboardApi)       : Promise.resolve(null),
      hasAudit  ? safe(getAuditStatsApi)             : Promise.resolve(null),
      hasQMS && seesQms('CAPA') ? safe(getEffectivenessStatsApi)     : Promise.resolve(null),
      safe(getMyHiddenTilesApi),
      hasQMS    ? safe(() => getDashboardInsightsApi()) : Promise.resolve(null),
      safe(getMyCalendarApi),
    ];
    Promise.all(calls).then(([q, u, d, l, r, a, ec, hidden, ins, cal]) => {
      setInsights(ins);
      setCalendar(cal);
      setQms(q);    setUsers(u);  setDms(d);
      setLms(l);    setReports(r); setAuditStats(a);
      setEcStats(ec);
      setHiddenTiles(Array.isArray(hidden) ? hidden : []);
      setLoading(false);
    });
  }, [hasQMS, hasUsers, hasDMS, hasLMS, hasReport, hasAudit, seesQms]);

  // The numbers and charts of one department, or of all.
  const pickDepartment = (d) => {
    setDepartment(d);
    safe(() => getDashboardInsightsApi(null, d)).then((ins) => ins && setInsights(ins));
  };

  // Without the quality product, or without rights to it, there are no insights; the same cards then stand beside the schedule.
  const noQuality = !hasQMS;
  const summary = (insights || noQuality) && (
    <ModuleSummary dms={hasDMS ? dms : null} lms={hasLMS ? lms : null}
                   auditStats={hasAudit ? auditStats : null} users={hasUsers ? users : null}
                   reports={hasReport ? reports : null} hiddenTiles={hiddenTiles}
                   columns={noQuality ? 2 : 3} navigate={navigate} routes={ROUTES} />
  );

  const roleName = (Array.isArray(user?.roles) ? user.roles[0] : user?.role) || '';

  // ── Stat cards per module ──────────────────────────────────────────────────
  // 2026-12-14 (Stage 15A, Batch-1 #3/#5): tiles now carry a `group` so they
  // render under QMS / DMS / LMS / System headings instead of one wall of
  // zeros, and each tile has an `onClick` to open the filtered view.
  const goQms = (tab, extra = '') => () => navigate(`${ROUTES.QMS}/${tab}${extra}`);
  const statCards = [
    hasUsers  && { key: 'totalUsers',        group: 'System', title: 'Total Users',        value: String(users?.totalElements ?? users?.totalUsers ?? '—'), subtitle: 'Active accounts',    icon: <PeopleIcon />,  color: '#1565C0', trend: 0, onClick: () => navigate(`${ROUTES.ADMIN}?tab=user`) },
    hasQMS    && { key: 'openRecords',       group: 'QMS',    title: 'Open Records',        value: String(qms?.totalOpenRecords ?? '—'),        subtitle: 'All QMS modules',     icon: <QmsIcon />,     color: '#E53935', trend: 0, onClick: goQms('capa') },
    hasQMS    && { key: 'openCapas',         group: 'QMS',    title: 'Open CAPAs',          value: String(qms?.capaOpen ?? '—'),                subtitle: 'Corrective actions',  icon: <AssignIcon />,  color: '#F57C00', trend: 0, onClick: goQms('capa') },
    hasQMS    && { key: 'openIncidents',     group: 'QMS',    title: 'Open Incidents',      value: String(qms?.incidentOpen ?? '—'),            subtitle: 'Reported incidents',  icon: <WarningIcon />, color: '#6A1B9A', trend: 0, onClick: goQms('incident') },
    hasQMS    && (ecStats?.overdue > 0 || ecStats?.dueIn30d > 0) && {
      key: 'ecDue30d',
      group: 'QMS',
      title: 'EC Due (30d)',
      value: String(ecStats?.dueIn30d ?? 0),
      subtitle: ecStats?.overdue > 0
        ? `${ecStats.overdue} overdue · effectiveness cycles`
        : 'Effectiveness cycles',
      icon: <CheckIcon />,
      color: ecStats?.overdue > 0 ? '#C62828' : '#00897B',
      trend: 0,
      onClick: goQms('capa'),
    },
    hasDMS    && { key: 'documents',         group: 'DMS',    title: 'Documents',           value: String(dms?.totalCount ?? dms?.total ?? '—'), subtitle: 'Managed docs',  icon: <DmsIcon />,     color: '#00897B', trend: 0, onClick: () => navigate(ROUTES.DMS) },
    hasDMS    && { key: 'pendingReview',     group: 'DMS',    title: 'Pending Review',      value: String(dms?.underReviewCount ?? '—'), subtitle: 'Awaiting approval', icon: <FolderIcon />, color: '#0277BD', trend: 0, onClick: () => navigate(ROUTES.DMS) },
    hasLMS    && { key: 'activePrograms',    group: 'LMS',    title: 'Active Programs',     value: String(lms?.activePrograms ?? '—'),          subtitle: 'Training programs',   icon: <LmsIcon />,     color: '#7B1FA2', trend: 0, onClick: () => navigate(ROUTES.LMS) },
    hasLMS    && { key: 'complianceRate',    group: 'LMS',    title: 'Compliance Rate',     value: lms?.overallComplianceRate != null && (lms?.activePrograms ?? 0) > 0 ? `${lms.overallComplianceRate.toFixed(1)}%` : '—', subtitle: 'Training compliance', icon: <CheckIcon />, color: '#2E7D32', trend: 0, onClick: () => navigate(ROUTES.LMS) },
    hasReport && { key: 'overallCompliance', group: 'System', title: 'Overall Compliance',  value: reports?.overallComplianceRate ? `${Number(reports.overallComplianceRate).toFixed(1)}%` : '—', subtitle: 'System-wide', icon: <ReportsIcon />, color: '#1565C0', trend: 0, onClick: () => navigate(ROUTES.REPORTS) },
    hasAudit  && { key: 'totalActions',      group: 'System', title: 'Total Actions',       value: String(auditStats?.totalEvents ?? '—'),     subtitle: 'Audit trail entries', icon: <AuditIcon />,   color: '#455A64', trend: 0, onClick: () => navigate(ROUTES.AUDIT) },
    hasAudit  && { key: 'failedLogins',      group: 'System', title: 'Failed Logins',       value: String(auditStats?.loginFailures ?? '—'),     subtitle: 'Last 30 days',        icon: <WarningIcon />, color: '#C62828', trend: 0, onClick: () => navigate(ROUTES.AUDIT) },
  ].filter(Boolean).filter((c) => !hiddenTiles.includes(c.key));

  // Stable section order for the grouped rows.
  const GROUP_ORDER = ['QMS', 'DMS', 'LMS', 'System'];
  const grouped = GROUP_ORDER
    .map((g) => ({ group: g, cards: statCards.filter((c) => c.group === g) }))
    .filter((g) => g.cards.length > 0);

  // ── Action required panel ──────────────────────────────────────────────────
  const actionItems = [
    hasQMS    && (qms?.totalOverdueRecords ?? 0) > 0 && { label: 'Overdue Records',      value: qms.totalOverdueRecords,            color: 'error'   },
    hasQMS    && (qms?.capaOpen ?? 0)            > 0 && { label: 'Open CAPAs',           value: qms.capaOpen,                       color: 'warning' },
    hasQMS    && (qms?.incidentOpen ?? 0)        > 0 && { label: 'Open Incidents',       value: qms.incidentOpen,                   color: 'error'   },
    hasQMS    && (qms?.changeControlPendingApproval ?? 0) > 0 && { label: 'Pending Change Controls', value: qms.changeControlPendingApproval, color: 'info' },
    hasQMS    && (ecStats?.overdue ?? 0) > 0 && { label: 'EC Cycles Overdue',    value: ecStats.overdue,                    color: 'error'   },
    hasQMS    && (ecStats?.dueIn7d ?? 0)  > 0 && { label: 'EC Cycles Due 7d',     value: ecStats.dueIn7d,                    color: 'warning' },
    hasQMS    && (qms?.complaintReportableToAuthority ?? 0) > 0 && { label: 'Reportable Complaints', value: qms.complaintReportableToAuthority, color: 'error' },
    hasDMS    && (dms?.pendingReview ?? 0)       > 0 && { label: 'Docs Pending Review', value: dms.pendingReview,                  color: 'warning' },
    hasLMS    && (lms?.overdueCount ?? 0)        > 0 && { label: 'Overdue Training',    value: lms.overdueCount,                   color: 'error'   },
    hasAudit  && (auditStats?.loginFailures ?? 0) > 0 && { label: 'Failed Logins',       value: auditStats.loginFailures,            color: 'error'   },
  ].filter(Boolean);

  const roleLabel = roleName.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const subtitleText = user?.designation || user?.department || 'Welcome back';
  const showRoleChip = !!roleName && !subtitleText.toLowerCase().includes(roleLabel.toLowerCase());

  // Every dashboard call runs in one Promise.all; show the page's shape
  // until all of them have answered instead of empty numbers that jump.
  if (loading) return <DashboardSkeleton />;

  return (
    <Box>
      <DashboardHero
        name={user?.name}
        roleLine={[subtitleText, showRoleChip ? roleLabel : null].filter(Boolean).join(' · ')}
        calendar={calendar}
        onPick={(k) => {
          setScheduleView(k === 'overdue' ? 'overdue' : k === 'week' ? 'week' : 'mine');
          document.getElementById('my-schedule')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* Overview: KPIs + charts on the left, personal / team schedule on the right. */}
      {hasQMS && insights ? (
        <Box id="my-schedule-anchor">
          <QmsInsightsSection data={insights} calendar={calendar}
                              scheduleView={scheduleView} onScheduleView={setScheduleView}
                              department={department} onDepartment={pickDepartment} />
        </Box>
      ) : noQuality ? (
        <Grid container spacing={2.5}>
          <Grid item xs={12} lg={8}>{summary}</Grid>
          {calendar && (
            <Grid item xs={12} lg={4} id="my-schedule" sx={{ scrollMarginTop: 80, mb: 3 }}>
              <PersonalCalendar data={calendar} view={scheduleView} onViewChange={setScheduleView} wide />
            </Grid>
          )}
        </Grid>
      ) : calendar && (
        <Box sx={{ mb: 3, maxWidth: 520 }} id="my-schedule">
          <PersonalCalendar data={calendar} view={scheduleView} onViewChange={setScheduleView} />
        </Box>
      )}

      {/* With the insights section, the rest of the system is one row of
          matching cards; without it (no QMS access) the older layout stays. */}
      {!noQuality && summary}

      {!summary && grouped.map(({ group, cards }) => (
        <Box key={group} sx={{ mb: 2.5 }}>
          <Typography
            variant="overline"
            sx={{
              display: 'block', mb: 0.75, letterSpacing: '.08em',
              color: 'text.secondary', fontWeight: 700,
            }}
          >
            {group}
          </Typography>
          <Grid container spacing={2.5}>
            {cards.map(({ key, ...stat }) => (
              <Grid item xs={12} sm={6} lg key={key} sx={{ minWidth: { lg: 220 } }}>
                <StatCard {...stat} />
              </Grid>
            ))}
          </Grid>
        </Box>
      ))}

      {/* No access to anything */}
      {!loading && grouped.length === 0 && (
        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <Typography variant="h6" color="text.secondary">
              Your role ({roleLabel}) has view-only access. Contact your administrator for more access.
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* ── ROW 1: Primary module overview + Action Required ── */}
      {!summary && (
      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>

        {/* QMS Overview — full-featured module card */}
        {hasQMS && qms && !insights && (
          <Grid item xs={12} lg={8}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="h6">QMS Overview</Typography>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Chip label={`${qms.totalOpenRecords} Open`} size="small" color="warning" />
                    <Chip label={`${qms.totalOverdueRecords} Overdue`} size="small"
                      color={qms.totalOverdueRecords > 0 ? 'error' : 'default'} />
                  </Box>
                </Box>
                <Divider sx={{ mb: 1.5 }} />

                {/* Per-module rows */}
                {[
                  { label: 'CAPA',             color: '#7b1fa2',
                    items: [{ k: 'Open', v: qms.capaOpen }, { k: 'In Progress', v: qms.capaInProgress }, { k: 'Pending', v: qms.capaPendingApproval }, { k: 'Closed', v: qms.capaClosed }],
                    badges: [qms.capaOverdue > 0 && { label: `${qms.capaOverdue} Overdue`, bg: '#fdecea', fg: '#c62828' }, qms.capaCritical > 0 && { label: `${qms.capaCritical} Critical`, bg: '#fff3e0', fg: '#e65100' }].filter(Boolean) },
                  { label: 'Deviation',        color: '#1565c0',
                    items: [{ k: 'Open', v: qms.deviationOpen }, { k: 'In Progress', v: qms.deviationInProgress }, { k: 'Closed', v: qms.deviationClosed }],
                    badges: [qms.deviationOverdue > 0 && { label: `${qms.deviationOverdue} Overdue`, bg: '#fdecea', fg: '#c62828' }].filter(Boolean) },
                  { label: 'Incident',         color: '#c62828',
                    items: [{ k: 'Open', v: qms.incidentOpen }, { k: 'In Progress', v: qms.incidentInProgress }, { k: 'Closed', v: qms.incidentClosed }],
                    badges: [qms.incidentOverdue > 0 && { label: `${qms.incidentOverdue} Overdue`, bg: '#fdecea', fg: '#c62828' }, qms.incidentCriticalSeverity > 0 && { label: `${qms.incidentCriticalSeverity} Critical`, bg: '#fff3e0', fg: '#e65100' }].filter(Boolean) },
                  { label: 'Change Control',   color: '#2e7d32',
                    items: [{ k: 'Open', v: qms.changeControlOpen }, { k: 'Pending Approval', v: qms.changeControlPendingApproval }, { k: 'Closed', v: qms.changeControlClosed }],
                    badges: [qms.changeControlOverdue > 0 && { label: `${qms.changeControlOverdue} Overdue`, bg: '#fdecea', fg: '#c62828' }].filter(Boolean) },
                  { label: 'Market Complaint', color: '#e65100',
                    items: [{ k: 'Open', v: qms.complaintOpen }, { k: 'In Progress', v: qms.complaintInProgress }, { k: 'Closed', v: qms.complaintClosed }],
                    badges: [qms.complaintOverdue > 0 && { label: `${qms.complaintOverdue} Overdue`, bg: '#fdecea', fg: '#c62828' }, qms.complaintReportableToAuthority > 0 && { label: `${qms.complaintReportableToAuthority} Reportable`, bg: '#fce4ec', fg: '#880e4f' }].filter(Boolean) },
                ].map((mod) => (
                  <Box key={mod.label} sx={{ display: 'flex', alignItems: 'center', mb: 1,
                    borderLeft: `3px solid ${mod.color}`, pl: 1.5, py: 0.5,
                    borderRadius: '0 4px 4px 0', bgcolor: 'action.hover' }}>
                    <Typography variant="caption" fontWeight={700} sx={{ minWidth: 120, color: mod.color }}>
                      {mod.label}
                    </Typography>
                    <Box sx={{ display: 'flex', flex: 1, gap: 2.5 }}>
                      {mod.items.map(({ k, v }) => (
                        <Box key={k} sx={{ textAlign: 'center', minWidth: 44 }}>
                          <Typography variant="body2" fontWeight={800} color={v > 0 ? 'text.primary' : 'text.disabled'}>{v ?? 0}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: 9 }}>{k}</Typography>
                        </Box>
                      ))}
                    </Box>
                    {mod.badges.length > 0 && (
                      <Box sx={{ display: 'flex', gap: 0.5, ml: 1, flexShrink: 0 }}>
                        {mod.badges.map((b) => (
                          <Box key={b.label} sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: b.bg }}>
                            <Typography variant="caption" fontWeight={700} sx={{ color: b.fg, fontSize: 10 }}>{b.label}</Typography>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                ))}

                {/* Status + Priority footer */}
                <Divider sx={{ my: 1.25 }} />
                <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.5, letterSpacing: 0.5 }}>STATUS</Typography>
                    <Box sx={{ display: 'flex', gap: 2 }}>
                      {Object.entries(qms.statusBreakdown || {}).map(([k, v]) => (
                        <Box key={k} sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" fontWeight={700}>{v}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: 9 }}>{k.replace(/_/g, ' ')}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.5, letterSpacing: 0.5 }}>PRIORITY</Typography>
                    <Box sx={{ display: 'flex', gap: 2 }}>
                      {[{ k: 'CRITICAL', color: '#c62828' }, { k: 'HIGH', color: '#e65100' }, { k: 'MEDIUM', color: '#1976d2' }, { k: 'LOW', color: '#388e3c' }].map(({ k, color }) => (
                        <Box key={k} sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" fontWeight={700} sx={{ color }}>{qms.priorityBreakdown?.[k] ?? 0}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: 9 }}>{k}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* DMS Overview — shown as primary card only when QMS not available */}
        {hasDMS && dms && !hasQMS && (
          <Grid item xs={12} lg={8}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Document Overview</Typography>
                <Divider sx={{ mb: 2 }} />
                <Grid container spacing={1.5}>
                  {[
                    { label: 'Total Docs',     value: dms.totalCount ?? 0, color: 'primary' },
                    { label: 'Published',      value: dms.effectiveCount ?? 0, color: 'success' },
                    { label: 'Pending Review', value: dms.underReviewCount  ?? 0, color: 'warning' },
                    { label: 'Draft',          value: dms.draftCount     ?? 0, color: 'info'    },
                    { label: 'Archived',       value: dms.obsoleteCount  ?? 0, color: 'default' },
                    { label: 'Expiring Soon',  value: dms.expiringSoon?.length   ?? 0, color: 'error'   },
                  ].map(({ label, value, color }) => (
                    <Grid item xs={6} sm={4} key={label}>
                      <Box sx={{ p: 1.5, borderRadius: 2, textAlign: 'center',
                        bgcolor: color !== 'default' ? `${color}.50` : 'grey.50',
                        border: '1px solid', borderColor: color !== 'default' ? `${color}.100` : 'grey.200' }}>
                        <Typography variant="h5" fontWeight={700} color={color !== 'default' ? `${color}.main` : 'text.secondary'}>{value}</Typography>
                        <Typography variant="caption" color="text.secondary">{label}</Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* Action Required — always visible, paired with the primary card */}
        <Grid item xs={12} lg={(hasQMS && qms && !insights) || (hasDMS && dms && !hasQMS) ? 4 : 12}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Action Required</Typography>
              <Divider sx={{ mb: 2 }} />
              {actionItems.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 4 }}>
                  <CheckIcon sx={{ fontSize: 40, color: 'success.main', mb: 1 }} />
                  <Typography variant="body2" color="text.secondary">All clear — no pending actions</Typography>
                </Box>
              ) : (
                <Grid container spacing={1.5}>
                  {actionItems.map(({ label, value, color }) => (
                    <Grid item xs={6} key={label}>
                      <Box sx={{ p: 1.5, borderRadius: 2, textAlign: 'center',
                        bgcolor: `${color}.50`, border: '1px solid', borderColor: `${color}.100` }}>
                        <Typography variant="h5" fontWeight={700} color={`${color}.main`}>{value}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{label}</Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      )}

      {/* ── ROW 2: DMS (if QMS shown) · Training & Compliance · Audit Trail ── */}
      {!summary && (() => {
        const row2 = [
          hasQMS && hasDMS && dms   && 'dms',
          hasLMS && lms             && 'lms',
          hasAudit && auditStats    && 'audit',
        ].filter(Boolean);
        if (row2.length === 0) return null;
        const md = row2.length === 3 ? 4 : row2.length === 2 ? 6 : 12;
        return (
          <Grid container spacing={2.5}>

            {/* DMS card — only in row 2 when QMS is also present */}
            {row2.includes('dms') && (
              <Grid item xs={12} md={md}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Document Overview</Typography>
                    <Divider sx={{ mb: 1.5 }} />
                    <Grid container spacing={1.25}>
                      {[
                        { label: 'Total Docs',     value: dms.totalCount ?? 0, color: 'primary' },
                        { label: 'Published',      value: dms.effectiveCount ?? 0, color: 'success' },
                        { label: 'Pending Review', value: dms.underReviewCount  ?? 0, color: 'warning' },
                        { label: 'Draft',          value: dms.draftCount     ?? 0, color: 'info'    },
                        { label: 'Archived',       value: dms.obsoleteCount  ?? 0, color: 'default' },
                        { label: 'Expiring Soon',  value: dms.expiringSoon?.length   ?? 0, color: 'error'   },
                      ].map(({ label, value, color }) => (
                        <Grid item xs={6} key={label}>
                          <Box sx={{ p: 1, borderRadius: 2, textAlign: 'center',
                            bgcolor: color !== 'default' ? `${color}.50` : 'grey.50',
                            border: '1px solid', borderColor: color !== 'default' ? `${color}.100` : 'grey.200' }}>
                            <Typography variant="h6" fontWeight={700} color={color !== 'default' ? `${color}.main` : 'text.secondary'}>{value}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{label}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  </CardContent>
                </Card>
              </Grid>
            )}

            {/* Training & Compliance */}
            {row2.includes('lms') && (
              <Grid item xs={12} md={md}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Training &amp; Compliance</Typography>
                    <Divider sx={{ mb: 1.5 }} />
                    <Grid container spacing={1.25}>
                      {[
                        { label: 'Active Programs', value: lms.activePrograms    ?? 0, color: 'primary' },
                        { label: 'Mandatory',       value: lms.mandatoryPrograms ?? 0, color: 'warning' },
                        { label: 'Total Enrolled',  value: lms.totalEnrollments  ?? 0, color: 'info'    },
                        { label: 'In Progress',     value: lms.inProgressCount   ?? 0, color: 'info'    },
                        { label: 'Completed',       value: lms.completedCount    ?? 0, color: 'success' },
                        { label: 'Overdue',         value: lms.overdueCount      ?? 0, color: (lms.overdueCount ?? 0) > 0 ? 'error' : 'success' },
                      ].map(({ label, value, color }) => (
                        <Grid item xs={6} key={label}>
                          <Box sx={{ p: 1, borderRadius: 2, textAlign: 'center',
                            bgcolor: `${color}.50`, border: '1px solid', borderColor: `${color}.100` }}>
                            <Typography variant="h6" fontWeight={700} color={`${color}.main`}>{value}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{label}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                    {lms.overallComplianceRate != null && (lms.activePrograms ?? 0) > 0 && (
                      <Box sx={{ mt: 1.5 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">Overall Compliance</Typography>
                          <Typography variant="caption" fontWeight={700}
                            color={lms.overallComplianceRate >= 80 ? 'success.main' : lms.overallComplianceRate >= 50 ? 'warning.main' : 'error.main'}>
                            {lms.overallComplianceRate.toFixed(1)}%
                          </Typography>
                        </Box>
                        <LinearProgress variant="determinate" value={Math.min(lms.overallComplianceRate, 100)}
                          sx={{ height: 7, borderRadius: 4 }}
                          color={lms.overallComplianceRate >= 80 ? 'success' : lms.overallComplianceRate >= 50 ? 'warning' : 'error'} />
                      </Box>
                    )}
                    {lms.dueSoonEnrollments?.length > 0 && (
                      <Box sx={{ mt: 1.5 }}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary"
                          sx={{ display: 'block', mb: 0.5, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                          Due Soon ({lms.dueSoonEnrollments.length})
                        </Typography>
                        {lms.dueSoonEnrollments.slice(0, 3).map((e) => (
                          <Box key={e.id} sx={{ display: 'flex', justifyContent: 'space-between',
                            alignItems: 'center', py: 0.4, borderBottom: '1px solid', borderColor: 'divider' }}>
                            <Typography variant="caption" noWrap sx={{ flex: 1 }}>
                              {e.userName || `User #${e.userId}`} — {e.programCode || `#${e.programId}`}
                            </Typography>
                            <Chip label={e.dueDate} size="small" color="warning" variant="outlined"
                              sx={{ fontSize: 10, height: 18, ml: 1, flexShrink: 0 }} />
                          </Box>
                        ))}
                        {lms.dueSoonEnrollments.length > 3 && (
                          <Typography variant="caption" color="text.secondary">+{lms.dueSoonEnrollments.length - 3} more</Typography>
                        )}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            )}

            {/* Audit Trail */}
            {row2.includes('audit') && (
              <Grid item xs={12} md={md}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Audit Trail</Typography>
                    <Divider sx={{ mb: 1.5 }} />
                    <List dense disablePadding>
                      {[
                        { label: 'Total Actions',     value: auditStats.totalEvents     ?? 0, icon: <AuditIcon color="primary" /> },
                        { label: 'Successful Logins', value: Math.max(0, (auditStats.loginEvents ?? 0)), icon: <CheckIcon color="success" /> },
                        { label: 'Failed Logins',     value: auditStats.loginFailures     ?? 0, icon: <WarningIcon color="error" /> },
                        { label: 'Failed Actions',    value: auditStats.failureEvents    ?? 0, icon: <PeopleIcon color="info" /> },
                      ].map(({ label, value, icon }) => (
                        <ListItem key={label} disablePadding sx={{ py: 0.75 }}>
                          <ListItemAvatar sx={{ minWidth: 36 }}>
                            <Avatar sx={{ width: 28, height: 28, bgcolor: 'transparent' }}>{icon}</Avatar>
                          </ListItemAvatar>
                          <ListItemText primary={<Typography variant="body2">{label}</Typography>} />
                          <Typography variant="h6" fontWeight={700}>{value}</Typography>
                        </ListItem>
                      ))}
                    </List>
                  </CardContent>
                </Card>
              </Grid>
            )}
          </Grid>
        );
      })()}
    </Box>
  );
};

export default DashboardPage;
