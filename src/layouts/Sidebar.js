import React, { useMemo } from 'react';
import {
  Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText,
  Toolbar, Typography, Box, Divider, Avatar, Chip,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  VerifiedUser as QmsIcon,
  Description as DmsIcon,
  School as LmsIcon,
  BarChart as ReportsIcon,
  ManageSearch as AuditIcon,
  AdminPanelSettings as AdminIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { ROUTES } from '../utils/constants';
import { useAuth } from '../store/AuthContext';
import useMenuAccess from '../hooks/useMenuAccess';

export const DRAWER_WIDTH = 240;

// Phase 4 Stage 7P — Sidebar adopts useMenuAccess so the (perm || module
// || superadmin || role) visibility check lives in one hook shared with
// AdminPage. Each item now carries both `perms` (any-of permission codes)
// and `module` (moduleAccess key) — useMenuAccess gates on perms first,
// and the legacy moduleAccess key keeps old /auth/me payloads working
// during mid-rollout windows where permissions aren't yet populated.
const ADMIN_ANY_PERMS = [
  'USER_CREATE','USER_UPDATE','USER_MANAGE_ROLES','ROLE_VIEW','PERM_VIEW','DEPT_VIEW','SITE_VIEW','LICENSE_VIEW',
  'PASSWORD_POLICY_MANAGE','TCD_POLICY_MANAGE','ORG_TREE_VIEW',
];
const navItems = [
  { key: 'dashboard', label: 'Dashboard', icon: <DashboardIcon />, path: ROUTES.DASHBOARD, perms: ['MOD_DASHBOARD'], module: 'DASHBOARD' },
  { key: 'qms',       label: 'QMS',       icon: <QmsIcon />,       path: ROUTES.QMS,       perms: ['MOD_QMS'],       module: 'QMS' },
  { key: 'dms',       label: 'DMS',       icon: <DmsIcon />,       path: ROUTES.DMS,       perms: ['MOD_DMS'],       module: 'DMS' },
  { key: 'lms',       label: 'LMS',       icon: <LmsIcon />,       path: ROUTES.LMS,       perms: ['MOD_LMS'],       module: 'LMS' },
  { key: 'reports',   label: 'Reports',   icon: <ReportsIcon />,   path: ROUTES.REPORTS,   perms: ['MOD_REPORTS'],   module: 'REPORT' },
  { key: 'audit',     label: 'Audit',     icon: <AuditIcon />,     path: ROUTES.AUDIT,     perms: ['MOD_AUDIT'],     module: 'AUDIT' },
  // Admin visibility is any-of the admin perms so a narrowly-scoped admin
  // (e.g. only USER_VIEW) still sees the entry — individual tabs gate
  // themselves on their own permission.
  { key: 'admin',     label: 'Admin',     icon: <AdminIcon />,     path: ROUTES.ADMIN,     perms: ADMIN_ANY_PERMS,   module: 'USER' },
];

const Sidebar = ({ mobileOpen, onMobileClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, canAccessModule, appName } = useAuth();

  // Primary: perm-based gate via useMenuAccess (SYSTEM_OVERRIDE bypasses).
  const { items } = useMenuAccess(navItems);

  // Legacy fallback: if /auth/me didn't ship a permission list yet, fall
  // back to the moduleAccess flag so nothing silently disappears mid-rollout.
  const noPermsPayload = !user?.permissions || user.permissions.length === 0;
  const visibleItems = useMemo(
    () => items.filter((it) =>
      it.isVisible || (noPermsPayload && canAccessModule(it.module))
    ),
    [items, noPermsPayload, canAccessModule],
  );

  const roleName = Array.isArray(user?.roles) ? user.roles[0] : (user?.role || 'USER');

  const content = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36, fontSize: 16, fontWeight: 700 }}>{appName.replace(/^Baseras /, '')[0]}</Avatar>
          <Box>
            <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2} noWrap sx={{ fontSize: appName.length > 14 ? 14 : undefined }}>{appName}</Typography>
            <Typography variant="caption" color="text.secondary" lineHeight={1}>v1.0.0</Typography>
          </Box>
        </Box>
      </Toolbar>

      <List sx={{ flex: 1, px: 1.5, pt: 1.5 }}>
        {visibleItems.map(({ label, icon, path }) => {
          const active = location.pathname === path || location.pathname.startsWith(path + '/');
          return (
            <ListItem key={path} disablePadding sx={{ mb: 0.5 }}>
              <ListItemButton
                onClick={() => { navigate(path); onMobileClose?.(); }}
                selected={active}
                sx={{
                  borderRadius: 2,
                  '&.Mui-selected': {
                    bgcolor: 'primary.main',
                    color: 'white',
                    '& .MuiListItemIcon-root': { color: 'white' },
                    '&:hover': { bgcolor: 'primary.dark' },
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>{icon}</ListItemIcon>
                <ListItemText primary={label} primaryTypographyProps={{ fontSize: 14, fontWeight: active ? 600 : 400 }} />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      <Divider />
      {/* P1 · Batch-12 — Validated-state badge. Pins the environment\'s
          last IQ/OQ/PQ qualification date next to the user card so every
          screen shows regulators the validation state in one glance.
          REACT_APP_VALIDATED_AS_OF is set at build time per environment. */}
      {process.env.REACT_APP_VALIDATED_AS_OF && (
        <Box sx={{ px: 2, pb: 1 }}>
          <Chip
            size="small" color="success" variant="outlined"
            label={`Validated as of ${process.env.REACT_APP_VALIDATED_AS_OF}`}
            sx={{ height: 20, fontSize: 10, width: '100%' }}
          />
        </Box>
      )}
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Avatar sx={{ width: 36, height: 36, bgcolor: 'secondary.main', fontSize: 14 }}>
          {user?.name?.[0]?.toUpperCase() || 'U'}
        </Avatar>
        <Box sx={{ overflow: 'hidden', flex: 1 }}>
          <Typography variant="body2" fontWeight={600} noWrap>{user?.name || 'User'}</Typography>
          <Chip label={roleName} size="small" color="primary" variant="outlined" sx={{ height: 18, fontSize: 10, mt: 0.3 }} />
        </Box>
      </Box>
    </Box>
  );

  return (
    <>
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{ keepMounted: true }}
        sx={{ display: { xs: 'block', md: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
      >
        {content}
      </Drawer>
      <Drawer
        variant="permanent"
        sx={{ display: { xs: 'none', md: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', borderRight: '1px solid', borderColor: 'divider' } }}
        open
      >
        {content}
      </Drawer>
    </>
  );
};

export default React.memo(Sidebar);
