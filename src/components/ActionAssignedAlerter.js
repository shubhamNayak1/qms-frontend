import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Snackbar, Alert, AlertTitle, Button, Dialog, DialogTitle, DialogContent,
  DialogActions, List, ListItemButton, ListItemText, Chip, Stack, Typography,
  IconButton, Divider, Box,
} from '@mui/material';
import {
  Close as CloseIcon,
  OpenInNew as OpenIcon,
  Inbox as InboxIcon,
  AssignmentInd as AssignIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { getNotificationsApi } from '../api/notificationApi';
import { ROUTES } from '../utils/constants';

/*
 * ActionAssignedAlerter — Phase 4 Stage 8N.
 *
 * Proactively alerts the signed-in user when a new "action required"
 * notification lands in their queue while they are active in the app.
 * Without this they'd only see it on next bell-click.
 *
 * How it works
 *   • A delta-detector polls GET /notifications on a 90s cadence.
 *     Each item's id is remembered in sessionStorage (per-tab).
 *   • On a reload we treat whatever the API returns as the current
 *     baseline — no retroactive alerts after refresh.
 *   • When new ids appear AND they are flagged actionRequired (the
 *     backend fills that field on workflow-owner handoffs and
 *     reassignments), we fire a Snackbar with a CTA button.
 *   • Clicking "See details" opens a compact dialog listing just the
 *     new items with Open buttons. Each open navigates to the
 *     canonical record route; Dismiss drops it from the "new" set so
 *     the badge count in the Snackbar stays honest.
 *   • The dialog's own Close dismisses everything new.
 *
 * Design notes
 *   • sessionStorage, not localStorage — switching tabs or opening
 *     another window each gets its own "seen" set so the user can
 *     split-screen without the alert going silent.
 *   • Separate from NotificationPanel: the bell still shows
 *     everything. This surface shows "what you need to act on now".
 */

const POLL_MS = 90_000;
const SEEN_KEY = 'qms_action_seen_ids';

const KNOWN_ROUTES = Object.values(ROUTES).sort((a, b) => b.length - a.length);

// Walk a URL back to the nearest registered SPA route. Mirrors the
// resolver inside NotificationPanel — kept local so this component is
// self-contained.
const resolveRoute = (pathname) => {
  if (KNOWN_ROUTES.includes(pathname)) return pathname;
  const seg = pathname.replace(/\/$/, '').split('/');
  for (let i = seg.length - 1; i >= 1; i--) {
    const c = seg.slice(0, i).join('/') || '/';
    if (KNOWN_ROUTES.includes(c)) return c;
  }
  return ROUTES.DASHBOARD;
};

const loadSeen = () => {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
};
const saveSeen = (set) => {
  try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(set))); } catch { /* ignore */ }
};

const ActionAssignedAlerter = () => {
  const navigate = useNavigate();
  const [newItems, setNewItems] = useState([]);   // items to tell the user about
  const [snackOpen, setSnackOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const seenRef  = useRef(loadSeen());
  const seededRef = useRef(false);

  const dismissAll = useCallback(() => {
    // Mark every "new" item as seen so it doesn't alert again.
    newItems.forEach((n) => seenRef.current.add(n.id));
    saveSeen(seenRef.current);
    setNewItems([]);
    setSnackOpen(false);
    setDialogOpen(false);
  }, [newItems]);

  const dismissOne = (id) => {
    seenRef.current.add(id);
    saveSeen(seenRef.current);
    setNewItems((cur) => cur.filter((x) => x.id !== id));
  };

  const openItem = (n) => {
    dismissOne(n.id);
    setSnackOpen(false);
    setDialogOpen(false);
    if (!n.link) { navigate(ROUTES.DASHBOARD); return; }
    try {
      const url = new URL(n.link);
      if (url.origin === window.location.origin) {
        navigate(resolveRoute(url.pathname) + url.search + url.hash);
        return;
      }
      window.location.href = n.link;
    } catch {
      const [pathname, ...rest] = n.link.split('?');
      const search = rest.length ? '?' + rest.join('?') : '';
      navigate(resolveRoute(pathname) + search);
    }
  };

  const check = useCallback(async () => {
    try {
      const resp = await getNotificationsApi();
      const payload = resp?.data?.data || resp?.data || {};
      const list = Array.isArray(payload.notifications) ? payload.notifications : [];

      // First tick of this tab: seed the seen set with whatever the
      // server has. We don't want to spam the user with "new" items
      // that were really already there before they signed in.
      if (!seededRef.current) {
        list.forEach((n) => { if (n.id != null) seenRef.current.add(n.id); });
        saveSeen(seenRef.current);
        seededRef.current = true;
        return;
      }

      const additions = list.filter((n) => n.id != null && !seenRef.current.has(n.id)
                                   && (n.actionRequired || n.severity === 'CRITICAL'));
      if (additions.length === 0) return;
      // Deduplicate against what we're already showing.
      setNewItems((cur) => {
        const seenHere = new Set(cur.map((x) => x.id));
        const merged = [...cur];
        additions.forEach((a) => { if (!seenHere.has(a.id)) merged.push(a); });
        return merged;
      });
      setSnackOpen(true);
    } catch {
      // Silent — the bell badge is the authoritative counter.
    }
  }, []);

  useEffect(() => {
    check();
    const id = setInterval(check, POLL_MS);
    return () => clearInterval(id);
  }, [check]);

  const count = newItems.length;
  const snackLabel = useMemo(() => {
    if (count === 0) return '';
    if (count === 1) {
      const n = newItems[0];
      return n.title || 'New action assigned';
    }
    return `${count} new actions require your attention`;
  }, [count, newItems]);

  return (
    <>
      <Snackbar
        open={snackOpen && count > 0}
        autoHideDuration={8000}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        onClose={(_e, reason) => { if (reason !== 'clickaway') setSnackOpen(false); }}
      >
        <Alert
          severity="warning"
          icon={<AssignIcon />}
          variant="filled"
          onClose={dismissAll}
          sx={{ minWidth: 340, boxShadow: 4 }}
          action={
            <Stack direction="row" spacing={1}>
              <Button color="inherit" size="small" onClick={() => setDialogOpen(true)}>
                See details
              </Button>
            </Stack>
          }
        >
          <AlertTitle sx={{ mb: 0 }}>Action required</AlertTitle>
          <Typography variant="body2">{snackLabel}</Typography>
        </Alert>
      </Snackbar>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <InboxIcon color="warning" />
          <Box sx={{ flex: 1 }}>
            New actions assigned to you
            <Typography variant="caption" color="text.secondary" display="block">
              {count} item{count === 1 ? '' : 's'} appeared since you last looked.
            </Typography>
          </Box>
          <IconButton size="small" onClick={() => setDialogOpen(false)}><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          {count === 0 ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">Nothing new.</Typography>
            </Box>
          ) : (
            <List disablePadding>
              {newItems.map((n, i) => (
                <React.Fragment key={n.id}>
                  <ListItemButton alignItems="flex-start" onClick={() => openItem(n)}>
                    <ListItemText
                      disableTypography
                      primary={
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography variant="body2" fontWeight={700} sx={{ flex: 1 }}>
                            {n.title}
                          </Typography>
                          {n.recordNumber && (
                            <Chip label={n.recordNumber} size="small"
                              sx={{ fontFamily: 'monospace', fontSize: 10, height: 18 }} />
                          )}
                        </Stack>
                      }
                      secondary={
                        <Box sx={{ mt: 0.5 }}>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {n.message}
                          </Typography>
                          <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
                            {n.category && <Chip label={n.category} size="small" variant="outlined"
                              sx={{ fontSize: 10, height: 18 }} />}
                            {n.status && <Chip label={n.status.replace(/_/g, ' ')} size="small" variant="outlined"
                              sx={{ fontSize: 10, height: 18 }} />}
                            {n.actionRequired && <Chip label={n.actionRequired} size="small" color="warning"
                              sx={{ fontSize: 10, height: 18 }} />}
                          </Stack>
                        </Box>
                      }
                    />
                    <IconButton size="small" edge="end" onClick={(e) => { e.stopPropagation(); openItem(n); }}>
                      <OpenIcon fontSize="small" />
                    </IconButton>
                  </ListItemButton>
                  {i < newItems.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={dismissAll}>Dismiss all</Button>
          <Button variant="contained" onClick={() => setDialogOpen(false)}>Done</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default ActionAssignedAlerter;
