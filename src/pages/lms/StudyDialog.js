import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  LinearProgress, Link, Stack, Typography,
} from '@mui/material';
import { CheckCircle as DoneIcon, PlayArrow as StartIcon } from '@mui/icons-material';
import { getEnrollmentByIdApi, getProgramByIdApi, startTrainingApi, updateProgressApi } from '../../api/lmsApi';
import SafeHtml from '../../components/SafeHtml';
import DmsDocumentLink from '../qms/DmsDocumentLink';

const isWeb = (url) => /^https?:\/\//i.test(url || '');

/** The trainee's own copy of a course: start it, open each item and confirm it was read. */
const StudyDialog = ({ enrollmentId, onClose, onUpdated }) => {
  const [training, setTraining] = useState(null);
  const [course, setCourse] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await getEnrollmentByIdApi(enrollmentId);
      const { data: p } = await getProgramByIdApi(data.data.programId);
      setTraining(data.data); setCourse(p.data);
    } catch (err) { setError(err.response?.data?.message || 'The training could not be loaded.'); }
  }, [enrollmentId]);
  useEffect(() => {
    setTraining(null); setCourse(null); setError(null);
    if (enrollmentId) load();
  }, [enrollmentId, load]);

  const run = async (call) => {
    setBusy(true); setError(null);
    try { await call(); await load(); onUpdated?.(); }
    catch (err) { setError(err.response?.data?.message || 'That did not work. Please try again.'); }
    finally { setBusy(false); }
  };

  const items = [...(course?.contents || [])].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
  const read = new Set((training?.contentProgress || []).filter((c) => c.isCompleted).map((c) => c.contentId));
  const waiting = ['ALLOCATED', 'ENROLLED'].includes(training?.status);
  const open = waiting || training?.status === 'IN_PROGRESS';
  const allRead = items.every((c) => !c.isRequired || read.has(c.id));

  const next = !training || waiting ? null
    : training.status === 'COMPLETED' ? 'You have completed this training.'
      : !allRead ? null
        : training.examEnabled ? 'You can take the exam now, under My training.'
          : 'Use “Mark complete” under My training to hand in your evidence.';

  return (
    <Dialog open={!!enrollmentId} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{course?.title || 'Training'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!training && !error && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
        {training && course && (
          <>
            {course.description && <Typography variant="body2" sx={{ mb: 2 }}>{course.description}</Typography>}
            {waiting && !training.selfPaced && (
              <Alert severity="info" sx={{ mb: 2 }}>This training has a class. You can read ahead; it starts when your attendance is marked.</Alert>
            )}
            {items.length > 0 && <LinearProgress variant="determinate" value={training.progressPercent || 0} sx={{ mb: 2, height: 6, borderRadius: 3 }} />}
            <Stack spacing={1.5}>
              {items.map((c) => (
                <Box key={c.id} sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="body2" fontWeight={600} sx={{ flex: 1, minWidth: 160 }}>{c.title}</Typography>
                    {!c.isRequired && <Chip size="small" variant="outlined" label="Optional" />}
                    {read.has(c.id)
                      ? <Chip size="small" color="success" icon={<DoneIcon />} label="Read" />
                      : open && (
                        <Button size="small" variant="outlined" disabled={busy}
                                onClick={() => run(() => updateProgressApi(training.id, { contentId: c.id, acknowledged: true, viewPercent: 100 }))}>
                          I have read this
                        </Button>
                      )}
                  </Box>
                  {isWeb(c.contentUrl) && <Link href={c.contentUrl} target="_blank" rel="noopener noreferrer" variant="body2">Open</Link>}
                  {c.dmsDocumentId && <Box sx={{ mt: 0.75 }}><DmsDocumentLink id={c.dmsDocumentId} number={c.dmsDocNumber || 'Document'} title={c.title} /></Box>}
                  {c.inlineContent && <Box sx={{ mt: 1 }}><SafeHtml html={c.inlineContent} /></Box>}
                </Box>
              ))}
            </Stack>
            {course.documentLinks?.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>Documents of this course</Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {course.documentLinks.map((d) => (
                    <DmsDocumentLink key={d.id} id={d.dmsDocumentId} number={d.dmsDocNumber} version={d.dmsDocVersion} title={d.dmsDocTitle} />
                  ))}
                </Stack>
              </Box>
            )}
            {next && <Alert severity="success" sx={{ mt: 2 }}>{next}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        {waiting && training.selfPaced && (
          <Button variant="contained" startIcon={<StartIcon />} disabled={busy} onClick={() => run(() => startTrainingApi(training.id))}>Start training</Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default StudyDialog;
