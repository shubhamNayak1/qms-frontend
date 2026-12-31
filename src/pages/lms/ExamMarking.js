import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Stack, TextField, Typography,
} from '@mui/material';
import { getExamsToMarkApi, markExamApi } from '../../api/lmsApi';
import { formatDateTime } from '../../utils/helpers';
import { EmptyState } from '../../components/ui';

const MarkDialog = ({ exam, onClose, onDone }) => {
  const [points, setPoints] = useState({});
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setPoints({}); setComments(''); setError(null); }, [exam]);
  if (!exam) return null;

  const written = exam.questions.filter((q) => q.points == null);
  const bad = (q) => { const v = points[q.id]; return v === undefined || v === '' || !Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > q.marks; };
  const ready = !written.some(bad);
  const total = exam.questions.reduce((s, q) => s + q.marks, 0);
  const got = exam.questions.reduce((s, q) => s + (q.points ?? (bad(q) ? 0 : Number(points[q.id]))), 0);
  const percent = total ? Math.round((got * 100) / total) : 0;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await markExamApi(exam.attemptId, {
        points: Object.fromEntries(written.map((q) => [q.id, Number(points[q.id])])), comments: comments.trim() || null,
      });
      onDone();
    } catch (e) { setError(e.response?.data?.message || 'The marks were not saved.'); } finally { setBusy(false); }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        Mark exam of {exam.userName}
        <Typography variant="body2" color="text.secondary">{exam.programCode} · {exam.programTitle} · attempt {exam.attemptNumber}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2}>
          {exam.questions.map((q, i) => (
            <Box key={q.id} sx={{ p: 1.5, border: '1px solid', borderColor: q.points == null ? 'primary.light' : 'divider', borderRadius: 2 }}>
              <Typography variant="body2" fontWeight={600}>{i + 1}. {q.text}</Typography>
              <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap' }}>
                <Box component="span" sx={{ color: 'text.secondary' }}>Answer: </Box>{q.answer || 'No answer given'}
              </Typography>
              {q.expected && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Expected: {q.expected}</Typography>}
              {q.points == null ? (
                <TextField size="small" type="number" label={`Points (0 to ${q.marks})`} value={points[q.id] ?? ''} sx={{ mt: 1.25, width: 160 }}
                           onChange={(e) => setPoints((p) => ({ ...p, [q.id]: e.target.value }))}
                           inputProps={{ min: 0, max: q.marks, step: 1 }} error={points[q.id] !== undefined && bad(q)} />
              ) : (
                <Chip size="small" sx={{ mt: 1 }} color={q.points ? 'success' : 'default'} label={`${q.points} of ${q.marks} · marked by the system`} />
              )}
            </Box>
          ))}
          <TextField label="Comment for the trainee" size="small" multiline minRows={2} value={comments} onChange={(e) => setComments(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3 }}>
        <Typography variant="body2" sx={{ flex: 1 }} color="text.secondary">
          {ready ? `${got} of ${total} points, ${percent}%: ${percent >= exam.passScore ? 'passed' : 'not passed'} (needs ${exam.passScore}%)` : 'Give points for every written answer.'}
        </Typography>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={!ready || busy}>Save result</Button>
      </DialogActions>
    </Dialog>
  );
};

/** Exams with written answers that wait for somebody to mark them. */
const ExamMarking = ({ onMarked }) => {
  const [exams, setExams] = useState(null);
  const [error, setError] = useState(null);
  const [marking, setMarking] = useState(null);

  const load = useCallback(() => {
    getExamsToMarkApi().then(({ data }) => { setExams(data?.data || []); setError(null); })
      .catch((e) => { setExams([]); setError(e.response?.data?.message || 'The exams could not be loaded.'); });
  }, []);
  useEffect(load, [load]);

  return (
    <Card sx={{ p: 2.5 }}>
      <Typography variant="h6">Exams to mark</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Exams with written answers. The trainee gets the result when you save it.</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!exams && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
      {exams?.length === 0 && !error && <EmptyState title="Nothing to mark" text="Exams with written answers appear here when a trainee hands them in." />}
      {(exams || []).map((x) => (
        <Box key={x.attemptId} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1.25, borderTop: '1px solid', borderColor: 'divider', flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 220 }}>
            <Typography variant="body2" fontWeight={600}>{x.userName}</Typography>
            <Typography variant="caption" color="text.secondary">{x.programCode} · {x.programTitle} · handed in {formatDateTime(x.submittedAt)}</Typography>
          </Box>
          {x.own ? <Chip size="small" label="Your own exam" /> : <Button size="small" variant="outlined" onClick={() => setMarking(x)}>Mark</Button>}
        </Box>
      ))}
      <MarkDialog exam={marking} onClose={() => setMarking(null)} onDone={() => { setMarking(null); load(); onMarked?.(); }} />
    </Card>
  );
};

export default ExamMarking;
