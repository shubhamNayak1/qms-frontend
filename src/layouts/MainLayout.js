import React, { useState, useCallback, Suspense } from 'react';
import { Box, Toolbar, Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, LinearProgress } from '@mui/material';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar, { DRAWER_WIDTH } from './Sidebar';
import Header from './Header';
import { STRIP_HEIGHT, TestAsStrip } from '../components/TestAs';
import Loader from '../components/Loader';
import ErrorBoundary from '../components/ErrorBoundary';
import GlobalSearchPalette from '../components/GlobalSearchPalette';
import KeyboardShortcutsHelp from '../components/KeyboardShortcutsHelp';
import SkipToMain from '../a11y/SkipToMain';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useAuth } from '../store/AuthContext';
import { ROUTES } from '../utils/constants';
import useIdleTimeout from '../hooks/useIdleTimeout';
import { getMeApi } from '../api/authApi';

const WARN_SECONDS = 15; // countdown shown in the dialog
const pingServer = () => { getMeApi().catch(() => {}); };

const MainLayout = () => {
  const [mobileOpen, setMobileOpen]     = useState(false);
  const { logout, user }                = useAuth();
  const navigate                        = useNavigate();
  const { pathname }                    = useLocation();
  const { helpOpen, setHelpOpen }       = useKeyboardShortcuts();

  const doLogout = useCallback(() => {
    logout();
    navigate(ROUTES.LOGIN);
  }, [logout, navigate]);

  // How long is set under Admin, Security, and comes with the signed-in person.
  const { secondsLeft, stay } = useIdleTimeout({
    idleMs: (user?.sessionIdleMinutes || 15) * 60_000,
    warnMs: WARN_SECONDS * 1000,
    onIdle: doLogout,
    onPing: pingServer,
  });

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <SkipToMain />
      {user?.testedBy && <TestAsStrip user={user} />}
      <Header onMobileMenuToggle={() => setMobileOpen((p) => !p)} />
      <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{
          flexGrow: 1,
          ml: { md: `${DRAWER_WIDTH}px` },
          width: { xs: '100%', md: `calc(100% - ${DRAWER_WIDTH}px)` },
          minHeight: '100vh',
          overflow: 'auto',
        }}
      >
        <Toolbar />
        {user?.testedBy && <Box sx={{ height: STRIP_HEIGHT }} />}
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
          {/* Pages are lazy-loaded. Without a boundary here, the first visit
              to a page suspended the whole app (header and sidebar too), so
              an open header menu lost its anchor and jumped to a corner. Now
              only the content area shows the loader. */}
          <Suspense fallback={<Loader />}>
            <ErrorBoundary resetKey={pathname}><Outlet /></ErrorBoundary>
          </Suspense>
        </Box>
      </Box>

      {/* Block #28 — global search palette, Cmd/Ctrl-K */}
      <GlobalSearchPalette />

      {/* Block #29 — keyboard shortcuts help overlay (toggled with ?) */}
      <KeyboardShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Idle warning dialog */}
      <Dialog open={secondsLeft != null} maxWidth="xs" fullWidth disableEscapeKeyDown>
        <LinearProgress
          variant="determinate"
          value={((secondsLeft || 0) / WARN_SECONDS) * 100}
          color="warning"
          sx={{ height: 4 }}
        />
        <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>Session Timeout Warning</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            You've been inactive for a while. You will be automatically logged out in:
          </Typography>
          <Typography
            variant="h3"
            fontWeight={700}
            color={(secondsLeft || 0) <= 5 ? 'error.main' : 'warning.main'}
            textAlign="center"
            sx={{ my: 2 }}
          >
            {secondsLeft || 0}s
          </Typography>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            Click <strong>Stay Logged In</strong> to continue your session.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button variant="outlined" color="inherit" onClick={doLogout}>
            Logout Now
          </Button>
          <Button variant="contained" onClick={stay} autoFocus>
            Stay Logged In
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MainLayout;
