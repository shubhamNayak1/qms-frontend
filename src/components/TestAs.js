import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, GlobalStyles, IconButton, InputBase, List, ListItemButton, ListItemText, Popover, Tooltip, Typography,
} from '@mui/material';
import { PeopleAlt as PeopleIcon } from '@mui/icons-material';
import { testAsPeopleApi, testAsStartApi, testAsStopApi } from '../api/authApi';
import { setTestAs } from '../utils/testAs';
import { forgetTypedText, hasTypedText } from '../utils/typedForms';

export const STRIP_HEIGHT = 40;

// The strip lies above everything, so the next person can be chosen with a record still open. The rest moves down.
const MOVED = {
  '.MuiAppBar-positionFixed': { top: `${STRIP_HEIGHT}px !important` },
  '.MuiDrawer-paperAnchorLeft, .MuiDrawer-paperAnchorRight': {
    top: `${STRIP_HEIGHT}px !important`, height: `calc(100% - ${STRIP_HEIGHT}px) !important`, maxHeight: 'none !important',
  },
  '.MuiDialog-container': { paddingTop: `${STRIP_HEIGHT}px` },
};

// eslint-disable-next-line no-alert
const mayLeave = () => !hasTypedText() || window.confirm('What you typed is not saved. Switch anyway?');
// Everything on the page belongs to the person before, so it is loaded afresh.
const goOnAs = (username) => { forgetTypedText(); setTestAs(username); window.location.reload(); };

const PeopleList = ({ anchorEl, onClose, current }) => {
  const [people, setPeople] = useState(null);
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const open = Boolean(anchorEl);

  useEffect(() => {
    if (!open) return;
    setFind(''); setError(null);
    testAsPeopleApi()
      .then(({ data }) => setPeople(data.data || []))
      .catch((e) => setError(e.response?.data?.message || 'The list of users could not be loaded.'));
  }, [open]);

  const shown = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    return (people || []).filter((p) => {
      const all = [p.name, p.username, p.department, ...p.roles, ...p.roles.map((r) => r.replace(/_/g, ' '))].join(' ').toLowerCase();
      return words.every((w) => all.includes(w));
    });
  }, [people, find]);

  const choose = async (person) => {
    if (!mayLeave()) return;
    setBusy(true); setError(null);
    try {
      await testAsStartApi(person.username);
      goOnAs(person.username);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not switch.');
      setBusy(false);
    }
  };

  return (
    <Popover open={open} sx={{ zIndex: (t) => t.zIndex.tooltip + 2 }} anchorEl={anchorEl} onClose={onClose}
             anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
             slotProps={{ paper: { sx: { width: 360, maxWidth: '95vw', maxHeight: '70vh', display: 'flex', flexDirection: 'column' } } }}>
      <Box sx={{ px: 2, pt: 1.5, pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="subtitle2" fontWeight={700}>Test as another user</Typography>
        <InputBase value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name, role or department" fullWidth autoFocus type="search"
                   inputProps={{ 'aria-label': 'Find a user by name, role or department' }} sx={{ fontSize: 14, mt: 0.5 }} />
      </Box>
      {error && <Alert severity="error" sx={{ borderRadius: 0 }}>{error}</Alert>}
      {!people && !error && <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={22} /></Box>}
      {people && <List dense sx={{ overflowY: 'auto', py: 0.5 }} aria-label="Users">
        {shown.map((p) => (
          <ListItemButton key={p.username} onClick={() => choose(p)} selected={p.username === current}
                          disabled={busy || !!p.blocked || p.username === current}>
            <ListItemText primary={p.name}
                          secondary={[p.roles.map((r) => r.replace(/_/g, ' ')).join(', '), p.department, p.blocked && `Not possible: ${p.blocked}`]
                            .filter(Boolean).join(' · ')} />
          </ListItemButton>
        ))}
        {!shown.length && <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 1.5 }}>Nobody found.</Typography>}
      </List>}
    </Popover>
  );
};

/** In the top bar of the support account on a test installation. */
export const TestAsButton = () => {
  const [anchor, setAnchor] = useState(null);
  const openIt = (e) => setAnchor(e.currentTarget);
  return (
    <>
      <Button onClick={openIt} startIcon={<PeopleIcon />} size="small" variant="outlined" color="warning"
              sx={{ display: { xs: 'none', sm: 'inline-flex' }, textTransform: 'none', whiteSpace: 'nowrap', mr: 0.5 }}>
        Test as
      </Button>
      <Tooltip title="Test as another user">
        <IconButton onClick={openIt} color="warning" aria-label="Test as another user" sx={{ display: { sm: 'none' } }}><PeopleIcon /></IconButton>
      </Tooltip>
      <PeopleList anchorEl={anchor} onClose={() => setAnchor(null)} />
    </>
  );
};

/** Above the page while testing, so nobody takes the page for a normal sign-in. */
export const TestAsStrip = ({ user }) => {
  const [anchor, setAnchor] = useState(null);
  const back = async () => {
    if (!mayLeave()) return;
    await testAsStopApi().catch(() => {});
    goOnAs(null);
  };
  const details = [(user.roles || []).map((r) => r.replace(/_/g, ' ')).join(', '), user.departmentName].filter(Boolean).join(' · ');
  return (
    <Box role="status" sx={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: (t) => t.zIndex.tooltip + 1, height: STRIP_HEIGHT, px: 2, display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'warning.light', color: 'common.black' }}>
      <GlobalStyles styles={MOVED} />
      <PeopleIcon fontSize="small" sx={{ display: { xs: 'none', sm: 'block' } }} />
      <Typography variant="body2" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>You are testing as </Box>
        <strong>{user.name}</strong>{details && ` · ${details}`}
      </Typography>
      <Button size="small" color="inherit" onClick={(e) => setAnchor(e.currentTarget)} sx={{ textTransform: 'none', whiteSpace: 'nowrap', flexShrink: 0, minHeight: '32px !important' }}>
        Switch user
      </Button>
      <Button size="small" color="inherit" variant="outlined" onClick={back} sx={{ textTransform: 'none', whiteSpace: 'nowrap', flexShrink: 0, minHeight: '32px !important' }}>
        Back<Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, whiteSpace: 'pre' }}>{` to ${user.testedBy}`}</Box>
      </Button>
      <PeopleList anchorEl={anchor} onClose={() => setAnchor(null)} current={user.username} />
    </Box>
  );
};
