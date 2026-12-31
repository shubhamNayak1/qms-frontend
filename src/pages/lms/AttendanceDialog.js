import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { getEnrollmentsApi, getSessionByIdApi, markAttendanceApi } from '../../api/lmsApi';
import { formatDate } from '../../utils/helpers';

/** Who was in the class? Being present starts the training for that person. */
const AttendanceDialog = ({ session, programId, onClose, onSaved }) => {
  const [people, setPeople] = useState(null);
  const [marks, setMarks] = useState({});      // enrollment id → { present, notes }
  const [open, setOpen] = useState(false);     // may attendance be marked today?
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!session) return;
    setPeople(null); setMarks({}); setError(null);
    Promise.all([getSessionByIdApi(session.id), getEnrollmentsApi({ programId, page: 0, size: 500 })])
      .then(([one, all]) => {
        const detail = one.data?.data || {};
        const marked = Object.fromEntries((detail.attendance || []).map((a) => [a.enrollmentId, a]));
        setPeople((all.data?.data?.content || []).filter((e) => marked[e.id] || ['ALLOCATED', 'ENROLLED', 'IN_PROGRESS'].includes(e.status)));
        setMarks(Object.fromEntries(Object.values(marked).map((a) => [a.enrollmentId, { present: a.isPresent, notes: a.notes || '' }])));
        setOpen(!!detail.withinAttendanceWindow && detail.status !== 'CANCELLED');
      })
      .catch((e) => setError(e.response?.data?.message || 'The attendance could not be loaded.'));
  }, [session, programId]);

  const set = (id, change) => setMarks((m) => ({ ...m, [id]: { ...m[id], ...change } }));
  const chosen = (people || []).filter((p) => typeof marks[p.id]?.present === 'boolean');

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await markAttendanceApi(session.id, {
        attendees: chosen.map((p) => ({
          userId: p.userId, userName: p.userName, enrollmentId: p.id,
          isPresent: marks[p.id].present, notes: marks[p.id].notes || undefined,
        })),
      });
      onSaved(); onClose();
    } catch (e) { setError(e.response?.data?.message || 'The attendance was not saved.'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!session} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Attendance{session ? `, ${formatDate(session.sessionDate)}` : ''}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!people && !error && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
        {people && !open && (
          <Alert severity="info" sx={{ mb: 2 }}>Attendance can be marked from 2 days before to 2 days after the session.</Alert>
        )}
        {people?.length === 0 && <Typography variant="body2" color="text.secondary">Nobody is assigned to this training yet.</Typography>}
        {people?.length > 0 && open && (
          <Button size="small" sx={{ mb: 1 }} onClick={() => people.forEach((p) => set(p.id, { present: true }))}>Mark all present</Button>
        )}
        <Stack spacing={1}>
          {(people || []).map((p) => (
            <Box key={p.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ flex: 1, minWidth: 150 }}>
                <Typography variant="body2" fontWeight={600}>{p.userName}</Typography>
                <Typography variant="caption" color="text.secondary">{p.userDepartment}</Typography>
              </Box>
              {open ? (
                <>
                  <ToggleButtonGroup exclusive size="small" value={marks[p.id]?.present ?? null} aria-label={`Attendance of ${p.userName}`}
                                     onChange={(_, v) => v !== null && set(p.id, { present: v })}>
                    <ToggleButton value color="success" sx={{ textTransform: 'none', py: 0.25 }}>Present</ToggleButton>
                    <ToggleButton value={false} color="error" sx={{ textTransform: 'none', py: 0.25 }}>Absent</ToggleButton>
                  </ToggleButtonGroup>
                  <TextField size="small" placeholder="Note" value={marks[p.id]?.notes || ''} onChange={(e) => set(p.id, { notes: e.target.value })}
                             inputProps={{ 'aria-label': `Note for ${p.userName}` }} sx={{ width: 130 }} />
                </>
              ) : (
                <Chip size="small" color={marks[p.id]?.present ? 'success' : 'default'}
                      label={marks[p.id] ? (marks[p.id].present ? 'Present' : 'Absent') : 'Not marked'} />
              )}
            </Box>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{open ? 'Cancel' : 'Close'}</Button>
        {open && <Button variant="contained" onClick={save} disabled={busy || chosen.length === 0}>Save attendance</Button>}
      </DialogActions>
    </Dialog>
  );
};

export default AttendanceDialog;
