import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, IconButton, LinearProgress, Typography } from '@mui/material';
import { ChevronLeft as PrevIcon, ChevronRight as NextIcon } from '@mui/icons-material';
import { Panel, UI } from '../../components/ui';
import { getTrainingMonthApi } from '../../api/lmsApi';
import { messageOf, MONTHS } from './planUi';

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The training sessions of a month. */
const CalendarView = ({ onOpenProgram }) => {
  const now = new Date();
  const [at, setAt] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let on = true;
    setData(null); setError(null);
    getTrainingMonthApi(at.y, at.m).then(({ data: d }) => on && setData(d.data)).catch((e) => { if (on) { setData({ byDate: {} }); setError(messageOf(e, 'The calendar could not be loaded.')); } });
    return () => { on = false; };
  }, [at]);
  const move = (n) => setAt(({ y, m }) => { const d = new Date(y, m - 1 + n, 1); return { y: d.getFullYear(), m: d.getMonth() + 1 }; });

  const blanks = (new Date(at.y, at.m - 1, 1).getDay() + 6) % 7;
  const count = new Date(at.y, at.m, 0).getDate();
  const sessions = useMemo(() => Object.values(data?.byDate || {}).flat(), [data]);
  const onDay = (day) => sessions.filter((s) => s.sessionDate <= day && day <= (s.sessionEndDate || s.sessionDate));
  const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());

  return (
    <Panel title={`${MONTHS[at.m - 1]} ${at.y}`} subtitle={data ? `${sessions.length} session${sessions.length === 1 ? '' : 's'}` : 'Loading…'}
      action={<Box>
        <Button size="small" onClick={() => setAt({ y: now.getFullYear(), m: now.getMonth() + 1 })}>Today</Button>
        <IconButton aria-label="Previous month" onClick={() => move(-1)}><PrevIcon /></IconButton>
        <IconButton aria-label="Next month" onClick={() => move(1)}><NextIcon /></IconButton>
      </Box>}>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {!data && <LinearProgress sx={{ mb: 1 }} />}
      <Box sx={{ overflowX: 'auto' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))', borderTop: '1px solid', borderLeft: '1px solid', borderColor: UI.hairline }}>
          {DAYS.map((d) => <Typography key={d} variant="caption" sx={{ p: 0.75, fontWeight: 700, color: 'text.secondary', borderRight: '1px solid', borderBottom: '1px solid', borderColor: UI.hairline }}>{d}</Typography>)}
          {Array.from({ length: Math.ceil((blanks + count) / 7) * 7 }, (_, i) => {
            const d = i - blanks + 1;
            const inside = d >= 1 && d <= count;
            const day = inside ? iso(at.y, at.m, d) : null;
            return (
              <Box key={i} sx={{ minHeight: 96, p: 0.5, borderRight: '1px solid', borderBottom: '1px solid', borderColor: UI.hairline, bgcolor: inside ? 'transparent' : UI.subtle }}>
                {inside && <Typography variant="caption" component="div" sx={{ px: 0.5, fontWeight: day === today ? 800 : 400, color: day === today ? 'primary.main' : 'text.secondary' }}>{d}</Typography>}
                {inside && onDay(day).map((s) => (
                  <Box key={s.sessionId} component="button" type="button" onClick={() => onOpenProgram(s.programId)}
                    title={[s.programTitle, s.startTime && `${s.startTime} to ${s.endTime || ''}`, s.venue, s.trainerName].filter(Boolean).join('\n')}
                    sx={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', fontSize: 12, border: 0, borderRadius: 1, p: 0.5, mb: 0.5, cursor: 'pointer', bgcolor: '#E8F0FE', color: '#1E3A8A',
                          ...(s.status === 'COMPLETED' && { bgcolor: '#D1FAE5', color: '#065F46' }) }}>
                    <b>{s.startTime?.slice(0, 5)}</b> {s.programTitle}
                    {s.venue && <Box component="span" sx={{ display: 'block', opacity: 0.8 }}>{s.venue}</Box>}
                  </Box>
                ))}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Panel>
  );
};

export default CalendarView;
