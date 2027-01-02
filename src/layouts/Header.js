import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AppBar, Toolbar, IconButton, Typography, Box, Avatar,
  Menu, MenuItem, ListItemIcon, Divider, Badge, Tooltip, Button,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Notifications as NotificationsIcon,
  Logout as LogoutIcon,
  Person as PersonIcon,
  NotificationsActive as NotifPrefsIcon,
  Subscriptions as ReportSubsIcon,
  Search as SearchIcon,
  HelpOutline as HelpIcon,
  LockReset as PasswordIcon,
  SwapHoriz as DelegationIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { DRAWER_WIDTH } from './Sidebar';
import { useAuth } from '../store/AuthContext';
import { ROUTES } from '../utils/constants';
import ProfileDrawer from '../components/ProfileDrawer';
import { TestAsButton } from '../components/TestAs';
import NotificationPanel from '../components/NotificationPanel';
// Phase 4 Stage 8N — proactive "action required" toast + modal.
import ActionAssignedAlerter from '../components/ActionAssignedAlerter';
import { getNotificationCountApi, getUnreadMessageCountApi } from '../api/notificationApi';
import { openGlobalSearch } from '../components/GlobalSearchPalette';

const POLL_INTERVAL = 600_000; // 10 minutes

const Header = ({ onMobileMenuToggle }) => {
  const { user, logout, appName, hasProduct } = useAuth();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl]     = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen,   setNotifOpen]  = useState(false);
  const [countData,   setCountData]  = useState({ totalCount: 0, criticalCount: 0, warningCount: 0, infoCount: 0 });
  const [unread, setUnread] = useState(0);
  const intervalRef = useRef(null);

  const fetchCount = useCallback(() => {
    getNotificationCountApi()
      .then(({ data: res }) => {
        const d = res?.data || res || {};
        setCountData({
          totalCount:    d.total    ?? 0,
          criticalCount: d.critical ?? 0,
          warningCount:  d.warning  ?? 0,
          infoCount:     d.info     ?? 0,
        });
      })
      .catch(() => {});
    getUnreadMessageCountApi()
      .then(({ data: res }) => setUnread(res?.data?.count ?? 0))
      .catch(() => {}); // silent — badge just stays at last known value
  }, []);

  useEffect(() => {
    fetchCount();
    intervalRef.current = setInterval(fetchCount, POLL_INTERVAL);
    return () => clearInterval(intervalRef.current);
  }, [fetchCount]);

  const handleLogout = () => {
    setAnchorEl(null);
    logout();
    navigate(ROUTES.LOGIN);
  };

  const handleProfileOpen = () => {
    setAnchorEl(null);   // close the dropdown first
    setProfileOpen(true);
  };

  const initials = user?.name
    ? user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    : 'U';

  return (
    <>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar>
          <IconButton edge="start" onClick={onMobileMenuToggle} aria-label="Open menu" sx={{ mr: 1, display: { md: 'none' } }}>
            <MenuIcon />
          </IconButton>

          {/* The sidebar already shows the product name on desktop. */}
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 600, fontSize: 16,
                                         visibility: { xs: 'visible', md: 'hidden' } }}>
            {appName}
          </Typography>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Button onClick={openGlobalSearch} startIcon={<SearchIcon />} color="inherit" variant="outlined" size="small"
                    aria-label="Search records and documents"
                    sx={{ display: { xs: 'none', sm: 'inline-flex' }, textTransform: 'none', color: 'text.secondary', borderColor: 'divider',
                          minWidth: 200, justifyContent: 'flex-start', mr: 1 }}>
              Search
            </Button>
            <Tooltip title="Search">
              <IconButton onClick={openGlobalSearch} aria-label="Search" sx={{ display: { sm: 'none' } }}><SearchIcon /></IconButton>
            </Tooltip>
            {user?.mayTestAs && !user.testedBy && <TestAsButton />}
            <Tooltip title="Help">
              <IconButton onClick={() => navigate(ROUTES.HELP)} aria-label="Help"><HelpIcon /></IconButton>
            </Tooltip>
            <Tooltip title={unread ? `Notifications, ${unread} unread message${unread === 1 ? '' : 's'}` : 'Notifications'}>
              <IconButton onClick={() => setNotifOpen(true)}>
                <Badge
                  badgeContent={(countData.totalCount || 0) + unread}
                  color={
                    countData.criticalCount > 0 ? 'error' :
                    countData.warningCount  > 0 ? 'warning' :
                    countData.infoCount     > 0 ? 'info' :
                    'default'
                  }
                  max={99}
                >
                  <NotificationsIcon />
                </Badge>
              </IconButton>
            </Tooltip>

            <Tooltip title={user?.name || 'Account'}>
              <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} sx={{ ml: 0.5 }}>
                <Avatar
                  src={user?.profilePictureUrl || undefined}
                  sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 14 }}
                >
                  {!user?.profilePictureUrl && initials}
                </Avatar>
              </IconButton>
            </Tooltip>
          </Box>

          {/* Dropdown menu */}
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={() => setAnchorEl(null)}
            PaperProps={{ sx: { minWidth: 200, mt: 1 } }}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          >
            <Box sx={{ px: 2, py: 1 }}>
              <Typography variant="subtitle2" fontWeight={600} noWrap>
                {user?.name || 'Admin User'}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {user?.email || ''}
              </Typography>
              {user?.designation && (
                <Typography variant="caption" color="primary.main" noWrap display="block" sx={{ mt: 0.2 }}>
                  {user.designation}
                </Typography>
              )}
            </Box>
            <Divider />
            <MenuItem onClick={handleProfileOpen}>
              <ListItemIcon><PersonIcon fontSize="small" /></ListItemIcon>
              View Profile
            </MenuItem>
            {!user?.testedBy && <MenuItem onClick={() => { setAnchorEl(null); navigate(ROUTES.CHANGE_PASSWORD); }}>
              <ListItemIcon><PasswordIcon fontSize="small" /></ListItemIcon>
              Change password
            </MenuItem>}
            {/* A stand-in covers document reviews and approvals. */}
            {(hasProduct('DMS') || hasProduct('QMS')) && <MenuItem onClick={() => { setAnchorEl(null); navigate(ROUTES.SETTINGS_DELEGATIONS); }}>
              <ListItemIcon><DelegationIcon fontSize="small" /></ListItemIcon>
              Out of office
            </MenuItem>}
            {/* Phase 4 Stage 8K — self-service notification prefs page. */}
            <MenuItem onClick={() => { setAnchorEl(null); navigate(ROUTES.SETTINGS_NOTIFICATIONS); }}>
              <ListItemIcon><NotifPrefsIcon fontSize="small" /></ListItemIcon>
              Notification preferences
            </MenuItem>
            {/* Phase 4 Stage 10D — self-service scheduled report subscriptions; they send quality reports only. */}
            {hasProduct('QMS') && <MenuItem onClick={() => { setAnchorEl(null); navigate(ROUTES.SETTINGS_REPORT_SUBSCRIPTIONS); }}>
              <ListItemIcon><ReportSubsIcon fontSize="small" /></ListItemIcon>
              Report subscriptions
            </MenuItem>}
            <Divider />
            <MenuItem onClick={handleLogout} sx={{ color: 'error.main' }}>
              <ListItemIcon><LogoutIcon fontSize="small" color="error" /></ListItemIcon>
              Logout
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      {/* Profile side panel */}
      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />

      {/* Notification panel */}
      <NotificationPanel open={notifOpen} onClose={() => { setNotifOpen(false); fetchCount(); }} />

      {/* Phase 4 Stage 8N — proactive alerter for newly assigned actions. */}
      <ActionAssignedAlerter />
    </>
  );
};

export default Header;
