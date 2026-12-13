import React, { lazy, Suspense, useMemo } from 'react';
import { useSearchParams, Navigate } from 'react-router-dom';
import {
  Box, Paper, Tab, Tabs, Typography,
} from '@mui/material';
import {
  Business as DeptIcon,
  Policy as PolicyIcon,
  SupervisorAccount as RoleIcon,
  PeopleAlt as UserIcon,
  Shield as PermIcon,
  CardMembership as LicenceIcon,
  LocationCity as SiteIcon,
  Info as VersionIcon,
  Dashboard as DashboardIcon,
  SwapHoriz as TransferIcon,
  Gavel as AccessReviewIcon,
  EventAvailable as DelegationIcon,
  Archive as RetentionIcon,
  PrivacyTip as DsarIcon,
  Fingerprint as AlcoaIcon,
  Lock as SecurityIcon,
  Groups as GroupsIcon,
  Email as SmtpIcon,
  AccountTree as WorkflowIcon,
  HelpOutline as HelpIcon,
  PictureAsPdf as PdfIcon,
  SettingsEthernet as ErpIcon,
  Assessment as MgmtReviewIcon,
  Timeline as RiskTrendIcon,
} from '@mui/icons-material';
import { useAuth } from '../../store/AuthContext';
import { ROUTES } from '../../utils/constants';
import Loader from '../../components/Loader';

/*
 * AdminPage — Phase 1 of the Admin module consolidation.
 *
 * Collapses the three previously-separate top-level menus (Users,
 * Organisation, Licenses) into one /admin page with seven tabs:
 *
 *   Department · Policy · Role · User · Permission · Licence · Site
 *
 * Phase 1 (this file): the Department, User, Licence and Site tabs
 * render the existing feature pages inside the tab shell. The Policy
 * tab exposes the existing Password Policy editor plus a "TCD Policy"
 * placeholder (lands in P1.3). The Role tab is read-only ("Create /
 * Edit coming in Phase 2") and the Permission tab is a Phase-2
 * placeholder with a matrix mock-up explainer.
 *
 * Phase 2 (planned ~1-2 weeks out):
 *   • Flyway + Catalogue of ~80 permissions.
 *   • Refactor 243 @PreAuthorize checks from hasAnyRole(...) to
 *     hasAuthority('perm.name').
 *   • New user_permissions table (grant / revoke overrides on top of
 *     role perms).
 *   • Create/Edit/Disable Role UI.
 *   • Permission matrix UI (Role × Perm + User × Perm).
 *
 * Access: SUPER_ADMIN or the new ADMIN role.
 */

// Lazy-load each tab body so the Admin bundle stays small.
const DepartmentsPage = lazy(() => import('../org/DepartmentsPage'));
const UsersPage       = lazy(() => import('../users/UsersPage'));
const LicensesPage    = lazy(() => import('../licenses/LicensesPage'));
const SiteProfilePage = lazy(() => import('../org/SiteProfilePage'));
const AdminPolicyTab  = lazy(() => import('./AdminPolicyTab'));
const AdminRoleTab    = lazy(() => import('./AdminRoleTab'));
const AdminPermissionTab = lazy(() => import('./AdminPermissionTab'));
const AdminVersionTab    = lazy(() => import('./AdminVersionTab'));
const AdminDashboardTab  = lazy(() => import('./AdminDashboardTab'));
// Phase 4 Stage 7L — Transfer-Records wizard (consumes Stage 7J per-record lines).
const AdminTransferRecordsTab = lazy(() => import('./AdminTransferRecordsTab'));
// Phase 4 Stage 7M — Access Review page.
const AdminAccessReviewTab    = lazy(() => import('./AdminAccessReviewTab'));
// Phase 4 Stage 7N — Out-of-Office / Delegation UI.
const AdminDelegationsTab     = lazy(() => import('./AdminDelegationsTab'));
// Phase 4 Stage 7O — Compliance trio (Retention / DSAR / ALCOA+).
const AdminRetentionTab       = lazy(() => import('./AdminRetentionTab'));
const AdminDsarTab            = lazy(() => import('./AdminDsarTab'));
const AdminAlcoaTab           = lazy(() => import('./AdminAlcoaTab'));
// Phase 4 Stage 8J — Security-settings (CAPTCHA threshold + lockout + password expiry)
// and User-Groups (CFT) admin surfaces.
const AdminSecuritySettingsTab = lazy(() => import('./AdminSecuritySettingsTab'));
const AdminUserGroupsTab       = lazy(() => import('./AdminUserGroupsTab'));
// Phase 4 Stage 8L — SMTP relay admin config.
const AdminSmtpTab             = lazy(() => import('./AdminSmtpTab'));
// Phase 4 Stage 9D — Workflow designer.
const AdminWorkflowTab         = lazy(() => import('./AdminWorkflowTab'));
// Phase 4 Stage 9F — Field help text editor.
const AdminFieldHelpTab        = lazy(() => import('./AdminFieldHelpTab'));
// Phase 4 Stage 9G — PDF template editor.
const AdminPdfTemplateTab      = lazy(() => import('./AdminPdfTemplateTab'));
// Phase 4 Stage 9H — ERP connectors.
const AdminErpTab              = lazy(() => import('./AdminErpTab'));
// Phase 4 Stage 10B — Management Review KPI pack.
const AdminManagementReviewTab = lazy(() => import('./AdminManagementReviewTab'));
// Phase 4 Stage 10C / 10G — Longitudinal risk trending.
const AdminRiskTrendingTab     = lazy(() => import('./AdminRiskTrendingTab'));

// Each tab's `perms` array is "any-of" — matches hasAnyPermission.
// SYSTEM_OVERRIDE bypasses every tab gate (handled inside hasPermission).
const TABS = [
  { key: 'department', label: 'Department', icon: <DeptIcon fontSize="small" />,    perms: ['DEPT_VIEW','DEPT_MANAGE'],                                 Component: DepartmentsPage },
  { key: 'policy',     label: 'Policy',     icon: <PolicyIcon fontSize="small" />,  perms: ['PASSWORD_POLICY_MANAGE','TCD_POLICY_MANAGE'],              Component: AdminPolicyTab },
  { key: 'role',       label: 'Role',       icon: <RoleIcon fontSize="small" />,    perms: ['ROLE_VIEW','ROLE_MANAGE'],                                 Component: AdminRoleTab },
  { key: 'user',       label: 'User',       icon: <UserIcon fontSize="small" />,    perms: ['USER_VIEW','USER_CREATE','USER_UPDATE','USER_DELETE'],     Component: UsersPage },
  { key: 'permission', label: 'Permission', icon: <PermIcon fontSize="small" />,    perms: ['PERM_VIEW','PERM_MANAGE'],                                 Component: AdminPermissionTab },
  { key: 'licence',    label: 'Licence',    icon: <LicenceIcon fontSize="small" />, perms: ['LICENSE_VIEW','LICENSE_MANAGE','LICENSE_ASSIGN'],          Component: LicensesPage },
  { key: 'site',       label: 'Site',       icon: <SiteIcon fontSize="small" />,    perms: ['SITE_VIEW','SITE_MANAGE'],                                 Component: SiteProfilePage },
  { key: 'dashboard',  label: 'Dashboard',  icon: <DashboardIcon fontSize="small" />, perms: ['ROLE_MANAGE'],                                            Component: AdminDashboardTab },
  // Phase 4 Stage 7L — SUPER_ADMIN only (backend enforces too).
  // Visible to any admin with USER_MANAGE so QA managers can review history
  // via the recent-transfers panel without executing.
  { key: 'transfer',   label: 'Transfer records', icon: <TransferIcon fontSize="small" />, perms: ['USER_MANAGE','ROLE_MANAGE'],                         Component: AdminTransferRecordsTab },
  // Phase 4 Stage 7M — any authenticated user needs "My queue" visibility;
  // cycles tab inside the page gates create/open/close with its own role checks server-side.
  { key: 'access-review', label: 'Access review', icon: <AccessReviewIcon fontSize="small" />, perms: ['USER_MANAGE','ROLE_MANAGE','PERM_MANAGE','PERM_VIEW'], Component: AdminAccessReviewTab },
  // Phase 4 Stage 7N — self-service OOO. Empty perms = visible to anyone
  // who already reached the Admin page (fallback allows it); the API itself
  // is isAuthenticated so each user only sees their own in/out lists.
  { key: 'delegations', label: 'Delegations', icon: <DelegationIcon fontSize="small" />, perms: [],                                                           Component: AdminDelegationsTab },
  // Phase 4 Stage 7O — Compliance trio (Retention / DSAR / ALCOA+).
  // Server-side RBAC: Retention + ALCOA+ allow SUPER_ADMIN or QA_MANAGER;
  // DSAR requires SUPER_ADMIN or DPO authority.
  { key: 'retention',   label: 'Retention',   icon: <RetentionIcon fontSize="small" />, perms: ['RETENTION_MANAGE','RETENTION_VIEW','ROLE_MANAGE'],           Component: AdminRetentionTab },
  { key: 'dsar',        label: 'DSAR',        icon: <DsarIcon fontSize="small" />,      perms: ['DSAR_MANAGE','DPO'],                                         Component: AdminDsarTab },
  { key: 'alcoa',       label: 'ALCOA+',      icon: <AlcoaIcon fontSize="small" />,     perms: ['ALCOA_VIEW','ALCOA_MANAGE','ROLE_MANAGE'],                   Component: AdminAlcoaTab },
  // Phase 4 Stage 8J — admin-tunable security thresholds (CAPTCHA, lockout, password expiry).
  { key: 'security',    label: 'Security',    icon: <SecurityIcon fontSize="small" />,  perms: ['ROLE_MANAGE'],                                              Component: AdminSecuritySettingsTab },
  // Phase 4 Stage 8I — Cross-Functional Teams / user groups.
  { key: 'groups',      label: 'User groups', icon: <GroupsIcon fontSize="small" />,    perms: ['USER_MANAGE','ROLE_MANAGE'],                                 Component: AdminUserGroupsTab },
  // Phase 4 Stage 8L — SMTP relay (SUPER_ADMIN only; server enforces).
  { key: 'smtp',        label: 'SMTP',        icon: <SmtpIcon fontSize="small" />,      perms: ['ROLE_MANAGE'],                                              Component: AdminSmtpTab },
  // Phase 4 Stage 9D — Workflow designer (SUPER_ADMIN only; server enforces).
  { key: 'workflow',    label: 'Workflow',    icon: <WorkflowIcon fontSize="small" />,  perms: ['ROLE_MANAGE'],                                              Component: AdminWorkflowTab },
  // Phase 4 Stage 9F — Field help text editor (QA_MANAGER or above; server enforces).
  { key: 'field-help',  label: 'Field help',  icon: <HelpIcon fontSize="small" />,      perms: ['ROLE_MANAGE'],                                              Component: AdminFieldHelpTab },
  // Phase 4 Stage 9G — PDF template editor (QA_MANAGER or above; server enforces).
  { key: 'pdf-templates', label: 'PDF templates', icon: <PdfIcon fontSize="small" />,   perms: ['ROLE_MANAGE'],                                              Component: AdminPdfTemplateTab },
  // Phase 4 Stage 9H — ERP connectors (SUPER_ADMIN only; server enforces).
  { key: 'erp',           label: 'ERP',           icon: <ErpIcon fontSize="small" />,    perms: ['ROLE_MANAGE'],                                              Component: AdminErpTab },
  // Phase 4 Stage 10B — Management Review KPI pack (QA_MANAGER+; server enforces).
  { key: 'mgmt-review',   label: 'Mgmt review',   icon: <MgmtReviewIcon fontSize="small" />, perms: ['ROLE_MANAGE'],                                           Component: AdminManagementReviewTab },
  // Phase 4 Stage 10C / 10G — Longitudinal risk trending (any authenticated admin; backend read-only).
  { key: 'risk-trending', label: 'Risk trend',    icon: <RiskTrendIcon fontSize="small" />, perms: [],                                                         Component: AdminRiskTrendingTab },
  // No perms needed — build / version info is safe to show to any
  // user that can reach the Admin page; downstream guards still hide
  // the tab for users without an admin role.
  { key: 'version',    label: 'Version',    icon: <VersionIcon fontSize="small" />, perms: [],                                                           Component: AdminVersionTab },
];

const AdminPage = () => {
  const { bootstrapping, hasAnyPermission, hasRole, isSuperAdmin } = useAuth();
  const [params, setParams] = useSearchParams();

  // Permission-based gating. Phase-2: visible tabs are those the user
  // carries any permission for. Legacy fallback — SUPER_ADMIN/ADMIN
  // role names still work during the rollout window before every user's
  // JWT is re-issued. A tab with perms:[] only shows when the page-level
  // gate has already admitted the user (SUPER_ADMIN or ADMIN role).
  const visibleTabs = useMemo(
    () => TABS.filter((t) => {
      const isAdminLevel = isSuperAdmin || hasRole('ADMIN');
      if (!t.perms || t.perms.length === 0) return isAdminLevel;
      return hasAnyPermission(t.perms) || isAdminLevel;
    }),
    [hasAnyPermission, isSuperAdmin, hasRole]
  );
  const allowed = visibleTabs.length > 0;

  const activeKey = useMemo(() => {
    const q = params.get('tab');
    if (visibleTabs.some((t) => t.key === q)) return q;
    return visibleTabs[0]?.key || 'department';
  }, [params, visibleTabs]);

  if (bootstrapping) return <Loader />;
  if (!allowed)      return <Navigate to={ROUTES.DASHBOARD} replace />;

  const handleChange = (_e, next) => {
    const sp = new URLSearchParams(params);
    sp.set('tab', next);
    setParams(sp, { replace: true });
  };

  const active = visibleTabs.find((t) => t.key === activeKey);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 3, pt: 2.5, pb: 1 }}>
        <Typography variant="h5" fontWeight={700}>Admin</Typography>
      </Box>

      <Paper square elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={activeKey}
          onChange={handleChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 2 }}
        >
          {visibleTabs.map((t) => (
            <Tab
              key={t.key}
              value={t.key}
              label={t.label}
              icon={t.icon}
              iconPosition="start"
              sx={{ minHeight: 48, textTransform: 'none', fontWeight: 500 }}
            />
          ))}
        </Tabs>
      </Paper>

      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <Suspense fallback={<Loader />}>
          {active && <active.Component />}
        </Suspense>
      </Box>
    </Box>
  );
};

export default AdminPage;
