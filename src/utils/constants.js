export const TOKEN_KEY = 'qms_token';
export const USER_KEY = 'qms_user';

export const ROUTES = {
  WELCOME: '/',
  LOGIN: '/login',
  CHANGE_PASSWORD: '/change-password',
  FORGOT_PASSWORD: '/forgot-password',
  DASHBOARD: '/dashboard',
  USERS: '/users',
  ORG: '/org',
  ORG_TREE:        '/org/tree',
  ORG_DEPARTMENTS: '/org/departments',
  ORG_SITE:        '/org/site',
  LICENSES: '/licenses',
  QMS: '/qms',
  QMS_CAPA:             '/qms/capa',
  QMS_DEVIATION:        '/qms/deviation',
  QMS_INCIDENT:         '/qms/incident',
  QMS_MARKET_COMPLAINT: '/qms/market-complaint',
  QMS_CHANGE_CONTROL:   '/qms/change-control',
  QMS_REGISTERS:        '/qms/registers',
  DMS: '/dms',
  LMS: '/lms',
  LMS_MY:           '/lms/my',
  LMS_TEAM:         '/lms/team',
  LMS_PROGRAMS:     '/lms/programs',
  LMS_ENROLLMENTS:  '/lms/enrollments',
  LMS_COMPLIANCE:   '/lms/compliance',
  LMS_MARKING: '/lms/marking',
  LMS_CERTIFICATES: '/lms/certificates',
  LMS_CALENDAR:     '/lms/calendar',
  LMS_PLANNING:     '/lms/planning',
  LMS_CHECKS:       '/lms/checks',
  LMS_EARLIER:      '/lms/earlier',
  REPORTS: '/reports',
  AUDIT: '/audit',
  // 2026-10-09 — Admin module (Phase 1). Replaces the three ex-top-level
  // menus Users / Organisation / Licenses. See src/pages/admin/AdminPage.js.
  ADMIN: '/admin',
  // Phase 4 Stage 8K — self-service notification preferences page.
  SETTINGS_NOTIFICATIONS: '/settings/notifications',
  SETTINGS_DELEGATIONS: '/settings/delegations',
  HELP: '/help',
  SETTINGS_REPORT_SUBSCRIPTIONS: '/settings/report-subscriptions',
  // Phase 4 Stage 11 — Custom report builder.
  REPORTS_CUSTOM: '/reports/custom',
};

/**
 * Department type — mirrors the backend DepartmentType enum.
 * Drives QMS workflow gating: QA = central reviewer, RA = regulatory.
 */
export const DEPARTMENT_TYPES = ['QA', 'RA', 'STANDARD'];

export const LICENSE_STATUS = ['AVAILABLE', 'ASSIGNED', 'REVOKED', 'EXPIRED'];

export const ROLES = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  USER: 'USER',
};
