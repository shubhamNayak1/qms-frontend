import React, { useMemo, useState } from 'react';
import {
  Box, Card, Typography, IconButton, Button, ToggleButton, ToggleButtonGroup,
  TextField, MenuItem, Tooltip,
} from '@mui/material';
import { ChevronLeft, ChevronRight, ErrorOutline as OverdueIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../utils/constants';
import { VIZ } from './charts';

/*
 * "My schedule" — compact month view + agenda. What it holds depends on who
 * is signed in (the backend decides, see DashboardInsightsService.calendar):
 *   admin      → every deadline on the site (scope SITE)
 *   HOD        → their own plus everything their department owes (DEPARTMENT)
 *   everyone   → what affects them: actions, records raised by or assigned
 *                to them, training, audits they lead, documents they own.
 */

const RECORD_ROUTES = {
  CAPA: ROUTES.QMS_CAPA, DEVIATION: ROUTES.QMS_DEVIATION, INCIDENT: ROUTES.QMS_INCIDENT,
  MARKET_COMPLAINT: ROUTES.QMS_MARKET_COMPLAINT, CHANGE_CONTROL: ROUTES.QMS_CHANGE_CONTROL,
};
const KIND_LABEL = {
  ACTION: 'Your action', RECORD_DUE: 'Raised by you', DEPT_COMMENT: 'Dept comment',
  ACTION_ITEM: 'Action item', EFFECTIVENESS: 'Effectiveness check', TRAINING: 'Training',
  TEAM_RECORD: 'Team', TEAM_TRAINING: 'Team training',
  ASSIGNED: 'Assigned to you', SITE_RECORD: 'Record', AUDIT: 'Audit', DOC_REVIEW: 'Document review',
};
const SCOPE_TEXT = {
  SITE: 'Every deadline across the site',
  DEPARTMENT: 'Your deadlines and your department’s',
  PERSONAL: 'Everything due that involves you',
};
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const asDate = (s) => new Date(`${s}T00:00:00`);
const fmtLong = (s) => (s ? asDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }) : 'No date');

const DateBadge = ({ date, overdue, today }) => {
  const d = date ? asDate(date) : null;
  const tone = overdue ? { bg: '#FEF2F2', fg: '#B91C1C', bd: '#FECACA' }
             : today   ? { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' }
             :           { bg: '#F8FAFC', fg: '#334155', bd: '#E2E8F0' };
  return (
    <Box sx={{ width: 44, flexShrink: 0, textAlign: 'center', borderRadius: 1.5, py: 0.5,
               bgcolor: tone.bg, color: tone.fg, border: '1px solid', borderColor: tone.bd }}>
      <Typography sx={{ fontSize: 10, fontWeight: 700, letterSpacing: '.06em', lineHeight: 1.2 }}>
        {d ? d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase() : '—'}
      </Typography>
      <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.1 }}>{d ? d.getDate() : ''}</Typography>
    </Box>
  );
};

const AgendaRow = ({ e, today, onOpen }) => (
  <Box component="button" type="button" onClick={() => onOpen(e)}
       sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', gap: 1.25, alignItems: 'center',
             px: 1, py: 0.9, borderRadius: 2, cursor: 'pointer',
             '&:hover, &:focus-visible': { bgcolor: '#F5F7FB' } }}>
    <DateBadge date={e.date} overdue={e.overdue} today={e.date === today} />
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Typography variant="body2" fontWeight={600} noWrap title={e.title}>{e.title}</Typography>
      <Typography variant="caption" color="text.secondary" noWrap component="div" title={e.subtitle}>{e.subtitle}</Typography>
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: e.mine ? VIZ.series1 : VIZ.series2 }} />
      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' } }}>
        {KIND_LABEL[e.kind] || e.kind}
      </Typography>
    </Box>
  </Box>
);

const PersonalCalendar = ({ data, view: viewProp, onViewChange, wide }) => {
  const navigate = useNavigate();
  const today = iso(new Date());
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(null);
  const [viewState, setViewState] = useState('all');
  const view = viewProp || viewState;
  const setView = onViewChange || setViewState;
  const [member, setMember] = useState('');
  const [dept, setDept] = useState('');
  const isHod = !!data?.isHod;
  const isAdmin = !!data?.isAdmin;
  const hasOthers = isHod || isAdmin;
  const othersLabel = isAdmin ? 'Others' : 'Team';

  const events = useMemo(() => {
    let list = data?.events || [];
    if (view === 'mine') list = list.filter((e) => e.mine);
    if (view === 'team') list = list.filter((e) => !e.mine);
    if (view === 'overdue') list = list.filter((e) => e.overdue && e.mine);
    if (view === 'week') {
      const end = iso(new Date(Date.now() + 7 * 864e5));
      list = list.filter((e) => e.mine && e.date >= today && e.date <= end);
    }
    if (member) {
      const name = (data?.teamMembers || []).find((m) => String(m.id) === String(member))?.name;
      list = list.filter((e) => e.ownerName === name || (e.subtitle || '').includes(name));
    }
    if (dept) list = list.filter((e) => e.department === dept);
    return list;
  }, [data, view, member, dept, today]);

  const byDay = useMemo(() => {
    const m = {};
    events.forEach((e) => { if (e.date) (m[e.date] = m[e.date] || []).push(e); });
    return m;
  }, [events]);

  const cells = useMemo(() => {
    const offset = (month.getDay() + 6) % 7;
    const start = new Date(month); start.setDate(1 - offset);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);

  const open = (e) => {
    if (e.recordType && e.recordId && RECORD_ROUTES[e.recordType]) navigate(`${RECORD_ROUTES[e.recordType]}?record=${e.recordId}`);
    else if (e.kind === 'TRAINING' || e.kind === 'TEAM_TRAINING') navigate(ROUTES.LMS);
    else if (e.kind === 'AUDIT') navigate(ROUTES.AUDIT);
    else if (e.kind === 'DOC_REVIEW') navigate(ROUTES.DMS);
  };

  const list = selected ? (byDay[selected] || []) : events;
  const overdueN = events.filter((e) => e.overdue).length;

  return (
    // `wide`: when the card spans the page (below lg), month and agenda sit
    // side by side instead of a very wide month above a long list.
    <Card sx={{ overflow: 'hidden', display: 'grid',
                gridTemplateColumns: wide ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)', lg: 'minmax(0, 1fr)' }
                                          : 'minmax(0, 1fr)' }}>
      <Box sx={{ px: 2.5, pt: 2.25, pb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" sx={{ lineHeight: 1.2 }}>My schedule</Typography>
            <Typography variant="caption" color="text.secondary">
              {SCOPE_TEXT[data?.scope] || (isHod ? SCOPE_TEXT.DEPARTMENT : SCOPE_TEXT.PERSONAL)}
            </Typography>
          </Box>
          {overdueN > 0 && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: '#B91C1C', bgcolor: '#FEF2F2',
                       px: 1, py: 0.25, borderRadius: 5, border: '1px solid #FECACA' }}>
              <OverdueIcon sx={{ fontSize: 15 }} />
              <Typography variant="caption" fontWeight={700}>{overdueN} overdue</Typography>
            </Box>
          )}
        </Box>

        {hasOthers && (
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            <ToggleButtonGroup size="small" exclusive value={['all', 'mine', 'team'].includes(view) ? view : null}
                               onChange={(_, v) => { if (v) { setView(v); if (v === 'mine') setMember(''); } }}
                               aria-label="Whose deadlines to show"
                               sx={{ '& .MuiToggleButton-root': { px: 1.5, py: 0.25, textTransform: 'none', fontWeight: 600 } }}>
              <ToggleButton value="all">All</ToggleButton>
              <ToggleButton value="mine">Mine</ToggleButton>
              <ToggleButton value="team">{othersLabel}</ToggleButton>
            </ToggleButtonGroup>
            {isAdmin && view !== 'mine' && (data?.departments || []).length > 1 && (
              <TextField select size="small" value={dept} onChange={(e) => setDept(e.target.value)}
                         SelectProps={{ displayEmpty: true }} sx={{ minWidth: 150, flex: 1, '& .MuiInputBase-input': { py: 0.6 } }}
                         inputProps={{ 'aria-label': 'Department' }}>
                <MenuItem value="">All departments</MenuItem>
                {data.departments.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
              </TextField>
            )}
            {!isAdmin && view !== 'mine' && (data?.teamMembers || []).length > 0 && (
              <TextField select size="small" value={member} onChange={(e) => setMember(e.target.value)}
                         SelectProps={{ displayEmpty: true }} sx={{ minWidth: 150, flex: 1, '& .MuiInputBase-input': { py: 0.6 } }}
                         inputProps={{ 'aria-label': 'Team member' }}>
                <MenuItem value="">Whole team</MenuItem>
                {data.teamMembers.map((m) => <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>)}
              </TextField>
            )}
          </Box>
        )}
        {(view === 'overdue' || view === 'week') && (
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
              Showing {view === 'overdue' ? 'your overdue items' : 'your items due in the next 7 days'}
            </Typography>
            <Button size="small" onClick={() => setView('all')}>Show all</Button>
          </Box>
        )}

        {/* Mini month */}
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>
            {month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </Typography>
          <IconButton size="small" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft fontSize="small" /></IconButton>
          <IconButton size="small" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight fontSize="small" /></IconButton>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 0.25 }}>
          {WEEKDAYS.map((w, i) => (
            <Typography key={i} variant="caption" color="text.disabled" sx={{ textAlign: 'center', fontWeight: 700, fontSize: 11 }}>{w}</Typography>
          ))}
          {cells.map((d) => {
            const key = iso(d);
            const items = byDay[key] || [];
            const inMonth = d.getMonth() === month.getMonth();
            const isToday = key === today;
            const isSel = key === selected;
            const late = items.some((e) => e.overdue);
            const mine = items.some((e) => e.mine);
            const team = items.some((e) => !e.mine);
            return (
              <Tooltip key={key} disableInteractive placement="top"
                       title={items.length ? `${items.length} item(s): ${items.slice(0, 3).map((e) => e.title).join(' • ')}${items.length > 3 ? ' …' : ''}` : ''}>
                <Box component="button" type="button" onClick={() => setSelected(isSel ? null : key)}
                     aria-label={`${fmtLong(key)}: ${items.length} item(s)${late ? ', overdue' : ''}`}
                     sx={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', py: 0.25 }}>
                  <Box sx={{
                    width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: isToday || isSel ? 700 : 500,
                    color: isSel ? '#fff' : isToday ? 'primary.main' : inMonth ? 'text.primary' : 'text.disabled',
                    bgcolor: isSel ? 'primary.main' : isToday ? '#E8F0FE' : 'transparent',
                    border: late && !isSel ? '1.5px solid #F87171' : '1.5px solid transparent',
                    transition: 'background-color .12s',
                    '&:hover': { bgcolor: isSel ? 'primary.main' : '#F1F5F9' },
                  }}>
                    {d.getDate()}
                  </Box>
                  <Box sx={{ display: 'flex', gap: '3px', height: 6, mt: '2px' }}>
                    {mine && <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: VIZ.series1 }} />}
                    {team && <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: VIZ.series2 }} />}
                  </Box>
                </Box>
              </Tooltip>
            );
          })}
        </Box>
        <Box sx={{ display: 'flex', gap: 1.75, mt: 0.75, justifyContent: 'center' }}>
          {[['Mine', VIZ.series1], ...(hasOthers ? [[othersLabel, VIZ.series2]] : [])].map(([l, c]) => (
            <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: c }} />
              <Typography variant="caption" color="text.secondary">{l}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid #F87171' }} />
            <Typography variant="caption" color="text.secondary">Overdue</Typography>
          </Box>
        </Box>
      </Box>

      {/* Agenda */}
      <Box sx={{ borderTop: wide ? { xs: '1px solid', md: 'none', lg: '1px solid' } : '1px solid',
                 borderLeft: wide ? { xs: 'none', md: '1px solid', lg: 'none' } : 'none',
                 borderColor: 'divider', bgcolor: '#FBFCFE', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', px: 2.5, pt: 1.5, pb: 0.5 }}>
          <Typography variant="overline" sx={{ flex: 1, fontWeight: 700, color: 'text.secondary', letterSpacing: '.08em' }}>
            {selected ? fmtLong(selected) : 'Up next'} · {list.length}
          </Typography>
          {selected && <Button size="small" onClick={() => setSelected(null)}>All dates</Button>}
        </Box>
        <Box sx={{ maxHeight: wide ? { xs: 360, md: 470, lg: 360 } : 360, overflowY: 'auto', px: 1.5, pb: 1.5 }}>
          {list.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
              {selected ? 'Nothing due on this day.' : 'Nothing scheduled. You’re all caught up.'}
            </Typography>
          ) : list.map((e) => <AgendaRow key={e.id} e={e} today={today} onOpen={open} />)}
        </Box>
      </Box>
    </Card>
  );
};

export default PersonalCalendar;
