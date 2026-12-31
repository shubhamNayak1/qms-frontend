import React, { lazy, Suspense, useMemo } from 'react';
import { useSearchParams, Navigate } from 'react-router-dom';
import {
  Autocomplete, Box, Button, ButtonBase, Card, InputAdornment, ListSubheader, MenuItem, TextField, Typography,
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
  SupportAgent as SupportIcon,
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
  Description as DocumentIcon,
  SettingsEthernet as ErpIcon,
  Assessment as MgmtReviewIcon,
  Timeline as RiskTrendIcon,
  Search as SearchIcon,
  Apartment as OrgGroupIcon,
  ManageAccounts as PeopleGroupIcon,
  VerifiedUser as ComplianceGroupIcon,
  Tune as ConfigGroupIcon,
  Insights as InsightsGroupIcon,
  Settings as SystemGroupIcon,
  HomeOutlined as HomeIcon,
} from '@mui/icons-material';
import { useAuth } from '../../store/AuthContext';
import { ROUTES } from '../../utils/constants';
import Loader from '../../components/Loader';
import PageHeader from '../../components/PageHeader';
import { Segmented, UI } from '../../components/ui';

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
const AdminSupportTab    = lazy(() => import('./AdminSupportTab'));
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
// Everything for DMS: types, numbering, Word and Excel templates, downloads and stamps.
const AdminDmsTab        = lazy(() => import('./AdminDmsTab'));
// Phase 4 Stage 9H — ERP connectors.
const AdminErpTab              = lazy(() => import('./AdminErpTab'));
// Phase 4 Stage 10B — Management Review KPI pack.
const AdminManagementReviewTab = lazy(() => import('./AdminManagementReviewTab'));
// Phase 4 Stage 10C / 10G — Longitudinal risk trending.
const AdminRiskTrendingTab     = lazy(() => import('./AdminRiskTrendingTab'));
// Admin home: what needs attention + what each section is for.
const AdminOverview            = lazy(() => import('./AdminOverview'));

// Sections are grouped so the page reads as a settings hub rather than one
// long strip of tabs. Keys are unchanged, so existing ?tab= links still work.
//
// Each section's `perms` array is "any-of" — matches hasAnyPermission.
// SYSTEM_OVERRIDE bypasses every gate (handled inside hasPermission).
// Server-side checks stay authoritative; these only decide what is shown.
// `product`: the section belongs to that product and is left out without it.
const GROUPS = [
  { key: 'org',        label: 'Organisation',          icon: <OrgGroupIcon />,
    blurb: 'How the company is set up: departments, the site and licence seats.' },
  { key: 'people',     label: 'People & access',       icon: <PeopleGroupIcon />,
    blurb: 'Who can sign in and what each person is allowed to do.' },
  { key: 'compliance', label: 'Security & compliance', icon: <ComplianceGroupIcon />,
    blurb: 'Password and sign-in rules, record retention, data-privacy requests and data-integrity checks.',
    other: 'Password and sign-in rules, and data-privacy requests.' },
  { key: 'config',     label: 'Configuration',         icon: <ConfigGroupIcon />,
    blurb: 'How the system behaves: approval workflows, forms, PDFs, the dashboard, email and ERP links.',
    other: 'How the system behaves: PDFs, the dashboard and email.' },
  { key: 'insights',   label: 'Insights',              icon: <InsightsGroupIcon />,
    blurb: 'Packs and trends for management review.' },
  { key: 'system',     label: 'System',                icon: <SystemGroupIcon />,
    blurb: 'Details of this installation.' },
];

// Plain-language "what is this for" per section, shown on the Admin home
// and at the top of each section.
const EXPLAIN = {
  department: 'Create departments and choose each one\u2019s head (HOD). The HOD approves their department\u2019s records.',
  site: 'The site\u2019s name, address and site head. The name appears on every exported record.',
  licence: 'Each user needs a licence seat to work in the modules. Assign, free up or add seats here.',
  user: 'Add people, reset passwords, switch accounts off, and set each person\u2019s department and roles.',
  groups: 'Named groups of people (for example a change-control team) that can be assigned work together.',
  role: 'A role is a bundle of permissions, like \u201cQA Head\u201d. Create roles and choose what each can do.',
  permission: 'The full list of permissions, and exceptions for a single person (allow or block one thing).',
  'access-review': 'Periodically ask managers to confirm that each person still needs the access they have.',
  delegations: 'When someone is away, let a colleague approve on their behalf for a set period.',
  support: 'BaserasTech uses this account to set up and support your system. You decide when it may be used.',
  transfer: 'When someone leaves or changes job, move their open records to another person in one go.',
  policy: { QMS: 'Password rules (length, expiry, re-use) and how many days each type of record may stay open.', other: 'Password rules: length, expiry and re-use.' },
  security: 'When to show a CAPTCHA, when to lock an account after failed sign-ins, and for how long.',
  retention: 'How long each kind of record is kept before it may be archived, and legal holds.',
  dsar: 'Requests from a person to see or remove their personal data (GDPR / DPDP).',
  alcoa: 'Run a self-check that records are attributable, legible, contemporaneous, original and accurate.',
  workflow: 'The approval steps each type of record goes through, and who signs at each step.',
  'field-help': 'The help text people see next to form fields. Edit it to match your procedures.',
  'pdf-templates': { QMS: 'How every PDF looks: company logo, header, footer, page numbers and watermark, for QMS records and reports, with a default design and optional designs per area.', other: 'How every PDF looks: company logo, header, footer, page numbers and watermark, for reports, with a default design and optional designs per area.' },
  dms: 'Everything for documents: their types, numbers and templates, how their PDFs look, who may download them, and how copies are stamped.',
  dashboard: 'Choose which dashboard tiles each role sees.',
  smtp: 'The mail server the system uses to send notifications, reminders and password resets.',
  erp: 'Links to ERP systems such as SAP, for batch and material look-ups.',
  'mgmt-review': 'The KPI pack for the periodic management review meeting.',
  'risk-trending': 'How the number and level of open risks has changed over time.',
  version: 'Which products and version are installed, and whether the server is healthy. Useful when contacting support.',
};

// Some texts mention quality records; `other` is the text without them.

// Sections that were put together: their old ?tab= links still work.
const MOVED = { documents: 'dms', 'doc-numbers': 'dms', 'doc-types': 'dms', 'doc-templates': 'dms', 'doc-settings': 'dms' };

const TABS = [
  // ── Organisation ──
  { key: 'department', group: 'org', label: 'Departments', icon: <DeptIcon />, perms: ['DEPT_VIEW','DEPT_MANAGE'], Component: DepartmentsPage,
    description: 'Departments, their type and head of department.' },
  { key: 'site', group: 'org', label: 'Site', icon: <SiteIcon />, perms: ['SITE_VIEW','SITE_MANAGE'], Component: SiteProfilePage,
    description: 'Site profile and registered details.' },
  { key: 'licence', group: 'org', label: 'Licences', icon: <LicenceIcon />, perms: ['LICENSE_VIEW','LICENSE_MANAGE','LICENSE_ASSIGN'], Component: LicensesPage,
    description: 'Seats per module and who holds them.' },

  // ── People & access ──
  { key: 'user', group: 'people', label: 'Users', icon: <UserIcon />, perms: ['USER_CREATE','USER_UPDATE','USER_DELETE','USER_MANAGE_ROLES'], Component: UsersPage,
    description: 'Accounts, roles, departments and sign-in status.' },
  { key: 'groups', group: 'people', label: 'User groups', icon: <GroupsIcon />, perms: ['USER_MANAGE','ROLE_MANAGE'], Component: AdminUserGroupsTab,
    description: 'Cross-functional teams that can be assigned as a group.' },
  { key: 'role', group: 'people', label: 'Roles', icon: <RoleIcon />, perms: ['ROLE_VIEW','ROLE_MANAGE'], Component: AdminRoleTab,
    description: 'Roles and the permissions each one grants.' },
  { key: 'permission', group: 'people', label: 'Permissions', icon: <PermIcon />, perms: ['PERM_VIEW','PERM_MANAGE'], Component: AdminPermissionTab,
    description: 'Permission catalogue and per-user overrides.' },
  // Any admin can review history; cycles gate create/open/close server-side.
  { key: 'access-review', group: 'people', label: 'Access review', icon: <AccessReviewIcon />, perms: ['USER_MANAGE','ROLE_MANAGE','PERM_MANAGE','PERM_VIEW'], Component: AdminAccessReviewTab,
    description: 'Periodic review of who has access to what.' },
  // Self-service out-of-office; each user sees only their own lists.
  { key: 'delegations', group: 'people', label: 'Delegations', icon: <DelegationIcon />, perms: [], Component: AdminDelegationsTab,
    description: 'Out-of-office cover: who acts for whom, and when.' },
  // SUPER_ADMIN executes (backend enforces); others see recent transfers.
  { key: 'transfer', product: 'QMS', group: 'people', label: 'Transfer records', icon: <TransferIcon />, perms: ['USER_MANAGE','ROLE_MANAGE'], Component: AdminTransferRecordsTab,
    description: 'Hand open records from one user to another.' },

  { key: 'support', group: 'people', label: 'BaserasTech support', icon: <SupportIcon />, perms: ['USER_MANAGE_ROLES','USER_UPDATE'], Component: AdminSupportTab,
    description: 'Switch the support access of BaserasTech on or off, and see what it did.' },

  // ── Security & compliance ──
  { key: 'policy', group: 'compliance', label: 'Policies', icon: <PolicyIcon />, perms: ['PASSWORD_POLICY_MANAGE','TCD_POLICY_MANAGE'], Component: AdminPolicyTab,
    description: 'Password and target-closure-date policies.', other: 'Password policy.' },
  { key: 'security', group: 'compliance', label: 'Security', icon: <SecurityIcon />, perms: ['ROLE_MANAGE'], Component: AdminSecuritySettingsTab,
    description: 'CAPTCHA threshold, account lockout and password expiry.' },
  // Retention + ALCOA+: SUPER_ADMIN or QA_MANAGER; DSAR: SUPER_ADMIN or DPO (server-side).
  { key: 'retention', product: 'QMS', group: 'compliance', label: 'Retention', icon: <RetentionIcon />, perms: ['RETENTION_MANAGE','RETENTION_VIEW','ROLE_MANAGE'], Component: AdminRetentionTab,
    description: 'How long each record type is kept, and legal holds.' },
  { key: 'dsar', group: 'compliance', label: 'DSAR', icon: <DsarIcon />, perms: ['DSAR_MANAGE','DPO'], Component: AdminDsarTab,
    description: 'Data subject access requests.' },
  { key: 'alcoa', product: 'QMS', group: 'compliance', label: 'ALCOA+', icon: <AlcoaIcon />, perms: ['ALCOA_VIEW','ALCOA_MANAGE','ROLE_MANAGE'], Component: AdminAlcoaTab,
    description: 'Data-integrity self-audit against ALCOA+ principles.' },

  // ── Configuration ──
  { key: 'workflow', product: 'QMS', group: 'config', label: 'Workflows', icon: <WorkflowIcon />, perms: ['ROLE_MANAGE'], Component: AdminWorkflowTab,
    description: 'Stages and approvers for each QMS record type.' },
  { key: 'field-help', product: 'QMS', group: 'config', label: 'Field help', icon: <HelpIcon />, perms: ['ROLE_MANAGE'], Component: AdminFieldHelpTab,
    description: 'Help text shown next to form fields.' },
  { key: 'pdf-templates', group: 'config', label: 'PDF templates', icon: <PdfIcon />, perms: ['ROLE_MANAGE'], roles: ['QA_HEAD', 'QA_MANAGER'], Component: AdminPdfTemplateTab,
    description: 'Layouts used when records are exported to PDF.' },
  { key: 'dms', product: 'DMS', group: 'config', label: 'DMS', icon: <DocumentIcon />, perms: ['DMS_SETTINGS','DMS_NUMBERING'], roles: ['QA_HEAD', 'QA_MANAGER'], Component: AdminDmsTab,
    description: 'Document types, numbering, Word and Excel templates, PDF design, logo, stamp, watermark, downloads and copies.' },
  { key: 'dashboard', group: 'config', label: 'Dashboard tiles', icon: <DashboardIcon />, perms: ['ROLE_MANAGE'], Component: AdminDashboardTab,
    description: 'Which dashboard tiles each role sees.' },
  { key: 'smtp', group: 'config', label: 'Email (SMTP)', icon: <SmtpIcon />, perms: ['ROLE_MANAGE'], Component: AdminSmtpTab,
    description: 'Outgoing mail relay for notifications.' },
  { key: 'erp', product: 'QMS', group: 'config', label: 'ERP connectors', icon: <ErpIcon />, perms: ['ROLE_MANAGE'], Component: AdminErpTab,
    description: 'Connections to ERP systems.' },

  // ── Insights ──
  { key: 'mgmt-review', product: 'QMS', group: 'insights', label: 'Management review', icon: <MgmtReviewIcon />, perms: ['ROLE_MANAGE'], Component: AdminManagementReviewTab,
    description: 'KPI pack for the periodic management review.' },
  { key: 'risk-trending', product: 'QMS', group: 'insights', label: 'Risk trend', icon: <RiskTrendIcon />, perms: [], Component: AdminRiskTrendingTab,
    description: 'How open risk has moved over time.' },

  // ── System ──
  { key: 'version', group: 'system', label: 'This installation', icon: <VersionIcon />, perms: [], Component: AdminVersionTab,
    description: 'The products, version and server of this installation.' },
];

/** Second-level navigation: the sections inside the selected group. */
const SectionNav = ({ items, value, onChange }) => (
  <Box role="tablist" aria-label="Admin sections"
       sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 0.5, px: 1 }}>
    {items.map((t) => {
      const sel = t.key === value;
      return (
        <ButtonBase key={t.key} role="tab" aria-selected={sel} onClick={() => onChange(t.key)}
                    sx={{ px: 1.5, py: 1.4, gap: 0.75, whiteSpace: 'nowrap', fontSize: 14, fontWeight: 600,
                          color: sel ? 'primary.main' : 'text.secondary',
                          boxShadow: sel ? 'inset 0 -2px 0 currentColor' : 'none',
                          '&:hover': { color: sel ? 'primary.main' : 'text.primary' },
                          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
          {React.cloneElement(t.icon, { sx: { fontSize: 18 } })}
          {t.label}
        </ButtonBase>
      );
    })}
  </Box>
);

const AdminPage = () => {
  const { bootstrapping, hasAnyPermission, hasRole, isSuperAdmin, hasProduct } = useAuth();
  const [params, setParams] = useSearchParams();

  // Permission-based gating. Legacy fallback: SUPER_ADMIN / ADMIN role names
  // still see everything during the rollout window before every user's JWT is
  // re-issued. A section with perms:[] only shows to admin-level users.
  const visibleTabs = useMemo(
    () => TABS.filter((t) => {
      if (!hasProduct(t.product)) return false;
      const isAdminLevel = isSuperAdmin || hasRole('ADMIN');
      if (!t.perms || t.perms.length === 0) return isAdminLevel;
      return hasAnyPermission(t.perms) || isAdminLevel || !!t.roles?.some(hasRole);
    }).map((t) => (hasProduct('QMS') || !t.other ? t : { ...t, description: t.other })),
    [hasAnyPermission, isSuperAdmin, hasRole, hasProduct]
  );
  const visibleGroups = useMemo(
    () => GROUPS
      .map((g) => ({ ...g, blurb: (!hasProduct('QMS') && g.other) || g.blurb, items: visibleTabs.filter((t) => t.group === g.key) }))
      .filter((g) => g.items.length > 0),
    [visibleTabs, hasProduct]
  );
  const explain = (key) => { const e = EXPLAIN[key]; return e?.QMS ? e[hasProduct('QMS') ? 'QMS' : 'other'] : e; };
  const allowed = visibleTabs.length > 0;

  // No ?tab (or ?tab=overview) opens the Admin home.
  const activeKey = useMemo(() => {
    const q = MOVED[params.get('tab')] || params.get('tab');
    if (visibleTabs.some((t) => t.key === q)) return q;
    return 'overview';
  }, [params, visibleTabs]);
  const isOverview = activeKey === 'overview';

  if (bootstrapping) return <Loader />;
  if (!allowed)      return <Navigate to={ROUTES.DASHBOARD} replace />;

  const open = (key) => {
    const sp = new URLSearchParams(params);
    sp.set('tab', key);
    sp.delete('section');
    setParams(sp, { replace: true });
  };

  const active = visibleTabs.find((t) => t.key === activeKey);
  const activeGroup = isOverview ? null : (visibleGroups.find((g) => g.key === active?.group) || visibleGroups[0]);
  const groupLabel = (key) => GROUPS.find((g) => g.key === key)?.label;

  return (
    <Box>
      <PageHeader
        title="Admin"
        subtitle="Set up the organisation, manage who can do what, and keep the system compliant. Start with anything under Needs attention."

        breadcrumbs={[
          { label: 'Dashboard', href: ROUTES.DASHBOARD },
          { label: 'Admin', href: isOverview ? undefined : `${ROUTES.ADMIN}?tab=overview` },
          ...(activeGroup ? [{ label: activeGroup.label }] : []),
          ...(active ? [{ label: active.label }] : []),
        ]}
        action={visibleTabs.length > 6 && (
          <Autocomplete
            size="small"
            options={visibleTabs}
            groupBy={(t) => groupLabel(t.group)}
            getOptionLabel={(t) => t.label}
            filterOptions={(opts, { inputValue }) => {
              const q = inputValue.trim().toLowerCase();
              if (!q) return opts;
              return opts.filter((t) => `${t.label} ${t.description} ${groupLabel(t.group)}`.toLowerCase().includes(q));
            }}
            renderOption={(props, t) => (
              <Box component="li" {...props} key={t.key} sx={{ gap: 1.25, alignItems: 'flex-start !important' }}>
                <Box sx={{ color: 'text.secondary', mt: 0.25 }}>{React.cloneElement(t.icon, { sx: { fontSize: 18 } })}</Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={600}>{t.label}</Typography>
                  <Typography variant="caption" color="text.secondary">{t.description}</Typography>
                </Box>
              </Box>
            )}
            value={null}
            blurOnSelect
            clearOnBlur
            onChange={(_e, t) => { if (t) open(t.key); }}
            sx={{ width: { xs: 'calc(100vw - 32px)', sm: 280 } }}
            renderInput={(p) => (
              <TextField {...p} placeholder="Find a setting"
                         InputProps={{ ...p.InputProps,
                           startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
            )}
          />
        )}
      />

      {/* Phones: one grouped dropdown instead of two rows of navigation. */}
      <TextField
        select fullWidth size="small" label="Section" value={activeKey}
        onChange={(e) => open(e.target.value)}
        sx={{ display: { xs: 'flex', sm: 'none' }, mb: 2, bgcolor: 'background.paper' }}
        SelectProps={{ renderValue: (k) => {
          if (k === 'overview') return 'Overview';
          const t = visibleTabs.find((x) => x.key === k);
          return t ? `${groupLabel(t.group)} · ${t.label}` : '';
        } }}
      >
        <MenuItem value="overview" sx={{ gap: 1.25 }}><HomeIcon sx={{ fontSize: 18, color: 'text.secondary' }} />Overview</MenuItem>
        {visibleGroups.flatMap((g) => [
          <ListSubheader key={`h-${g.key}`}>{g.label}</ListSubheader>,
          ...g.items.map((t) => (
            <MenuItem key={t.key} value={t.key} sx={{ gap: 1.25 }}>
              {React.cloneElement(t.icon, { sx: { fontSize: 18, color: 'text.secondary' } })}
              {t.label}
            </MenuItem>
          )),
        ])}
      </TextField>

      <Card sx={{ mb: 2.5, overflow: 'hidden', display: { xs: 'none', sm: 'block' } }}>
        {visibleGroups.length > 1 && (
          <Box sx={{ px: 1.5, pt: 1.5, pb: 1.25, bgcolor: UI.subtle, borderBottom: 1, borderColor: 'divider',
                     // Wrap onto a second line instead of scrolling sideways.
                     '& [role="tablist"]': { flexWrap: 'wrap', overflowX: 'visible' } }}>
            <Segmented
              ariaLabel="Admin areas"
              value={isOverview ? 'overview' : activeGroup?.key}
              onChange={(g) => open(g === 'overview' ? 'overview' : visibleGroups.find((x) => x.key === g).items[0].key)}
              options={[{ value: 'overview', label: 'Overview', icon: <HomeIcon /> },
                        ...visibleGroups.map((g) => ({ value: g.key, label: g.label, icon: g.icon }))]}
            />
          </Box>
        )}
        {activeGroup && <SectionNav items={activeGroup.items} value={activeKey} onChange={open} />}
      </Card>

      {/* What this section is for, in plain words. */}
      {!isOverview && active && explain(active.key) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2.5, px: 2, py: 1.25, borderRadius: 2.5,
                   bgcolor: '#F3F7FE', border: '1px solid #DCE7FB' }}>
          <Box sx={{ width: 32, height: 32, borderRadius: 2, flexShrink: 0, display: 'grid', placeItems: 'center',
                     bgcolor: '#fff', color: 'primary.main', '& svg': { fontSize: 18 } }}>{active.icon}</Box>
          <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
            <Box component="span" sx={{ fontWeight: 700 }}>{active.label}: </Box>{explain(active.key)}
          </Typography>
          <Button size="small" startIcon={<HomeIcon />} onClick={() => open('overview')} sx={{ flexShrink: 0, display: { xs: 'none', md: 'inline-flex' } }}>
            Overview
          </Button>
        </Box>
      )}

      {/* Some sections pad their own root (p: 2.5 / 3) and some don't; reset
          the root's padding so every section lines up with the header. */}
      <Box sx={{ '& > .MuiBox-root': { p: 0 },
                 // Phones: a wide table scrolls on its own, not the whole page.
                 '& .MuiTable-root': { display: { xs: 'block', sm: 'table' }, overflowX: 'auto' },
                 // Embedded pages (Departments, Users, ...) bring their own
                 // breadcrumbs; the Admin header already shows the path.
                 '& > .MuiBox-root > .MuiBox-root:first-of-type > .MuiBreadcrumbs-root': { display: 'none' } }}>
        <Suspense fallback={<Loader />}>
          {isOverview && (
            <AdminOverview onOpen={open}
                           groups={visibleGroups.map((g) => ({ ...g, items: g.items.map((t) => ({ ...t, explain: explain(t.key) })) }))} />
          )}
          {!isOverview && active && <active.Component key={active.key} />}
        </Suspense>
      </Box>
    </Box>
  );
};

export default AdminPage;
