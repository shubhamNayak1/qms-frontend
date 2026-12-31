import React, { useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { ROUTES, USER_KEY } from '../utils/constants';
import { getUser } from '../utils/helpers';
import { useAuth } from '../store/AuthContext';
import { onSessionEnded, resumeSession } from '../api/session';

/**
 * Shown when the session has ended while something typed is still on the page.
 * The person signs in again in another tab; this page then goes on with the
 * text as it was. Someone else signing in there gets their own start page here.
 */
const SessionEnded = () => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => onSessionEnded(() => setOpen(true)), []);
  useEffect(() => {
    if (!open) return undefined;
    const onStorage = (e) => {
      const now = e.key === USER_KEY && e.newValue ? getUser() : null;
      if (!now) return;
      resumeSession();
      if (now.id === user?.id) setOpen(false);
      else window.location.href = ROUTES.DASHBOARD;
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open, user?.id]);

  return (
    <Dialog open={open} maxWidth="xs" fullWidth sx={{ zIndex: (t) => t.zIndex.modal + 20 }}>
      <DialogTitle>Your session has ended</DialogTitle>
      <DialogContent>
        <Typography variant="body2">
          Nothing was saved, and what you typed is still on this page. Sign in again in a new tab as{' '}
          <strong>{user?.username}</strong>, then come back here and save.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => { window.location.href = ROUTES.LOGIN; }}>Leave without saving</Button>
        <Button variant="contained" onClick={() => window.open(ROUTES.LOGIN, '_blank')}>Sign in again</Button>
      </DialogActions>
    </Dialog>
  );
};

export default SessionEnded;
