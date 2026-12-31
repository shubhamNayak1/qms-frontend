import React, { useState } from 'react';
import { Grid, Card, Typography, Box, Button, MenuItem, TextField } from '@mui/material';
import {
  ErrorOutline as OverdueIcon, Schedule as SoonIcon, TaskAlt as ClosedIcon,
  Inventory2Outlined as OpenIcon, Speed as OnTimeIcon, Timelapse as CycleIcon,
  AssignmentTurnedIn as ActionIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { statusText } from '../../components/StatusChip';
import { ROUTES } from '../../utils/constants';
import { TrendChart, BarList, ColumnChart, SmallTrends, VIZ } from './charts';
import PersonalCalendar from './PersonalCalendar';
import { Panel, Kpi } from '../../components/ui';

const MODULE_LABEL = {
  CAPA: 'CAPA', DEVIATION: 'Deviation', INCIDENT: 'Incident',
  MARKET_COMPLAINT: 'Market Complaint', CHANGE_CONTROL: 'Change Control',
};
const MODULE_ROUTE = {
  CAPA: ROUTES.QMS_CAPA, DEVIATION: ROUTES.QMS_DEVIATION, INCIDENT: ROUTES.QMS_INCIDENT,
  MARKET_COMPLAINT: ROUTES.QMS_MARKET_COMPLAINT, CHANGE_CONTROL: ROUTES.QMS_CHANGE_CONTROL,
};

export { Panel };

/** Gradient welcome band with the day's headline numbers. */
export const DashboardHero = ({ name, roleLine, calendar, onPick }) => {
  const events = calendar?.events || [];
  const today = new Date().toISOString().slice(0, 10);
  const weekEnd = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const actions = events.filter((e) => e.kind === 'ACTION').length;
  const overdue = events.filter((e) => e.mine && e.overdue).length;
  const week = events.filter((e) => e.mine && e.date >= today && e.date <= weekEnd).length;
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const summary = actions + overdue + week === 0
    ? 'Nothing is waiting on you right now.'
    : [actions && `${actions} record${actions === 1 ? '' : 's'} waiting on you`,
       overdue && `${overdue} overdue`,
       week && `${week} due this week`].filter(Boolean).join(' · ');
  const stats = [
    { key: 'mine', label: 'On you', value: actions, icon: <ActionIcon /> },
    { key: 'overdue', label: 'Overdue', value: overdue, icon: <OverdueIcon />, alert: overdue > 0 },
    { key: 'week', label: 'This week', value: week, icon: <SoonIcon /> },
  ];
  return (
    <Box sx={{
      position: 'relative', overflow: 'hidden', borderRadius: '18px', mb: 3, color: '#fff',
      px: { xs: 2.5, md: 4 }, py: { xs: 2.5, md: 3 },
      background: 'linear-gradient(120deg, #0B3D91 0%, #1565C0 55%, #1E88E5 100%)',
      boxShadow: '0 10px 30px -12px rgba(21,101,192,.55)',
    }}>
      {/* soft decorative rings */}
      <Box aria-hidden sx={{ position: 'absolute', right: -60, top: -80, width: 260, height: 260, borderRadius: '50%',
                             border: '40px solid rgba(255,255,255,.06)' }} />
      <Box aria-hidden sx={{ position: 'absolute', right: 140, bottom: -110, width: 200, height: 200, borderRadius: '50%',
                             background: 'rgba(255,255,255,.05)' }} />
      <Box sx={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
        <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
          <Typography sx={{ fontSize: 13, opacity: 0.8, fontWeight: 600 }}>
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Typography>
          <Typography sx={{ fontSize: { xs: 22, md: 28 }, fontWeight: 800, lineHeight: 1.2, mt: 0.5 }}>
            {greet}, {name?.split(' ')[0] || 'there'}
          </Typography>
          <Typography sx={{ fontSize: 15, opacity: 0.92, mt: 0.75 }}>{summary}</Typography>
          {roleLine && <Typography sx={{ fontSize: 12, opacity: 0.7, mt: 0.5 }}>{roleLine}</Typography>}
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25, width: { xs: '100%', md: 'auto' } }}>
          {stats.map((s) => (
            <Box key={s.key} component="button" type="button" onClick={() => onPick?.(s.key)}
                 sx={{ all: 'unset', cursor: 'pointer', minWidth: { md: 112 }, px: { xs: 1.25, sm: 2 }, py: 1.25, borderRadius: 2.5,
                       bgcolor: s.alert ? 'rgba(254,202,202,.18)' : 'rgba(255,255,255,.12)',
                       border: '1px solid', borderColor: s.alert ? 'rgba(254,202,202,.55)' : 'rgba(255,255,255,.22)',
                       backdropFilter: 'blur(6px)', transition: 'background-color .15s',
                       '&:hover, &:focus-visible': { bgcolor: 'rgba(255,255,255,.2)' } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, opacity: 0.9 }}>
                {React.cloneElement(s.icon, { sx: { fontSize: 16 } })}
                <Typography noWrap sx={{ fontSize: { xs: 11, sm: 12 }, fontWeight: 600 }}>{s.label}</Typography>
              </Box>
              <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.2 }}>{s.value}</Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

/**
 * Dashboard overview: KPI strip, trend and "where work waits" on the left,
 * the personal schedule plus ageing / department load on the right.
 */
const QmsInsightsSection = ({ data, calendar, scheduleView, onScheduleView, department, onDepartment }) => {
  const navigate = useNavigate();
  const [trendTable, setTrendTable] = useState(false);
  const k = data?.kpis || {};
  const trend = data?.weeklyTrend || [];
  const sum = (arr, key) => arr.reduce((s, w) => s + w[key], 0);
  const raised4 = sum(trend.slice(-4), 'raised'), closed4 = sum(trend.slice(-4), 'closed');
  const raisedPrev = sum(trend.slice(-8, -4), 'raised'), closedPrev = sum(trend.slice(-8, -4), 'closed');
  const pct = (now, prev) => (prev ? Math.round(((now - prev) / prev) * 100) : null);
  const net = raised4 - closed4;

  const stages = (data?.openByStage || []).map((s) => ({ label: statusText(s.status), value: s.count }));
  const modules = (data?.byModule || []).filter((m) => m.open > 0 || m.closed > 0)
    .map((m) => ({ label: MODULE_LABEL[m.module] || m.module, value: m.open, accent: m.overdue, accentLabel: 'overdue', module: m.module }));
  const depts = (data?.byDepartment || []).map((d) => ({ label: d.department, value: d.open, accent: d.overdue, accentLabel: 'overdue' }));
  const aging = (data?.aging || []).map((a) => ({ label: a.bucket, value: a.count }));

  const byType = Object.keys(MODULE_LABEL).filter((m) => data?.raisedByModule?.[m])
    .map((m) => ({ label: MODULE_LABEL[m], values: data.raisedByModule[m] }));
  const causes = (data?.topCauses || []).map((c) => ({ label: c.label, value: c.count }));
  const repeats = (data?.repeatProblems || []).map((c) => ({ label: c.label, value: c.count }));

  const kpis = data ? [
    { key: 'open', icon: <OpenIcon />, label: 'Open records', value: k.open ?? 0,
      note: 'raised vs prior 4 weeks', delta: pct(raised4, raisedPrev), goodWhen: 'down',
      spark: trend.map((w) => w.raised), onClick: () => navigate(ROUTES.QMS_CAPA) },
    { key: 'overdue', icon: <OverdueIcon />, label: 'Overdue', value: k.overdue ?? 0, tone: '#B91C1C',
      note: k.open ? `${Math.round(((k.overdue || 0) / k.open) * 100)}% of open records` : 'nothing open' },
    { key: 'soon', icon: <SoonIcon />, label: 'Due in 7 days', value: k.dueThisWeek ?? 0, tone: '#B45309',
      note: 'reaching target date' },
    { key: 'closed', icon: <ClosedIcon />, label: 'Closed this month', value: k.closedThisMonth ?? 0,
      note: `closed vs prior 4 weeks`, delta: pct(closed4, closedPrev), spark: trend.map((w) => w.closed), sparkColor: VIZ.series2 },
    { key: 'ontime', icon: <OnTimeIcon />, label: 'Closed on time', value: k.onTimeRate == null ? '—' : `${k.onTimeRate}%`,
      note: k.closedLast90 ? `${k.closedLast90} closures · last 90 days` : 'no closures in 90 days' },
    { key: 'cycle', icon: <CycleIcon />, label: 'Avg. days to close', value: k.avgDaysToClose ?? '—',
      note: 'last 90 days' },
  ] : [];

  return (
    <Grid container spacing={2.5} sx={{ mb: 3 }}>
      <Grid item xs={12} lg={8} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, '& > *': { flexShrink: 0 }, '& > .MuiCard-root': { height: 'auto' } }}>
        {data && (
          <Card>
            <Box sx={{ px: 2.5, pt: 2, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h6">Quality at a glance</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>{department || data.scope}</Typography>
              {((data.departments || []).length > 1 || department) && (
                <TextField select size="small" value={department} onChange={(e) => onDepartment(e.target.value)}
                           SelectProps={{ displayEmpty: true }} sx={{ minWidth: 190, '& .MuiInputBase-input': { py: 0.6 } }}
                           inputProps={{ 'aria-label': 'Department for the numbers and charts' }}>
                  <MenuItem value="">All departments</MenuItem>
                  {(data.departments || []).map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                </TextField>
              )}
            </Box>
            <Box sx={{
              display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, p: 0.75,
              '& > *': { borderRight: '1px solid', borderBottom: '1px solid', borderColor: '#EEF0F4' },
              '& > *:nth-of-type(3n)': { borderRight: { md: 'none' } },
              '& > *:nth-of-type(2n)': { borderRight: { xs: 'none', md: '1px solid #EEF0F4' } },
              '& > *:nth-last-of-type(-n+3)': { borderBottom: { md: 'none' } },
              '& > *:nth-last-of-type(-n+2)': { borderBottom: { xs: 'none' } },
            }}>
              {kpis.map(({ key, ...p }) => <Kpi key={key} {...p} />)}
            </Box>
          </Card>
        )}

        {data && (
          <Panel
            title="Raised vs closed"
            subtitle={net > 0 ? `Backlog grew by ${net} in the last 4 weeks: more records raised than closed.`
                     : net < 0 ? `Backlog shrank by ${-net} in the last 4 weeks.`
                     : 'Raised and closed are balanced over the last 4 weeks.'}
            action={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                {[['Raised', VIZ.series1], ['Closed', VIZ.series2]].map(([l, c]) => (
                  <Box key={l} sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ width: 14, height: 3, borderRadius: 2, bgcolor: c }} />
                    <Typography variant="caption" color="text.secondary">{l}</Typography>
                  </Box>
                ))}
                <Button size="small" onClick={() => setTrendTable((v) => !v)}>{trendTable ? 'Chart' : 'Table'}</Button>
              </Box>
            }
          >
            <TrendChart data={trend} showTable={trendTable} height={230} />
          </Panel>
        )}

        {data && (
          <Panel title="Raised by type" subtitle="New records per week, last 12 weeks" sx={{ height: 'auto' }}>
            <SmallTrends rows={byType} weeks={trend.map((w) => w.weekStart)} />
          </Panel>
        )}

        {data && (
          <Grid container spacing={2.5}>
            <Grid item xs={12} md={6}>
              <Panel title="Most frequent causes" subtitle="Root causes named in CAPAs, last 12 months">
                <BarList rows={causes} emptyText="No root causes named yet." />
              </Panel>
            </Grid>
            <Grid item xs={12} md={6}>
              <Panel title="Repeat problems" subtitle="Repeated deviations, and complaints on the same product, last 12 months">
                <BarList rows={repeats} emptyText="Nothing came back in the last 12 months." />
              </Panel>
            </Grid>
          </Grid>
        )}

        {data && (
          <Grid container spacing={2.5} sx={{ flex: { lg: 1 } }}>
            <Grid item xs={12} md={6}>
              {/* Stretched to match the column beside it: spread the bars
                  evenly down the card rather than leave space at the bottom. */}
              <Panel title="Where work is waiting" subtitle="Open records by current stage"
                     sx={{ display: 'flex', flexDirection: 'column' }}
                     bodySx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column',
                           '& > ul': { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } }}>
                  <BarList rows={stages} emptyText="No open records." />
                </Box>
              </Panel>
            </Grid>
            {/* Module and department load share a column so it ends level
                with "Where work is waiting" instead of leaving a gap. */}
            <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              <Panel title="Open records by module" subtitle="Red share is past its target date" sx={{ height: 'auto' }}>
                <BarList rows={modules} onClick={(r) => navigate(MODULE_ROUTE[r.module])} emptyText="No records yet." />
              </Panel>
              {depts.length > 1 && (
                <Panel title="Load by department" subtitle="Open records · red share overdue" sx={{ height: 'auto', flex: 1 }}>
                  <BarList rows={depts} />
                </Panel>
              )}
            </Grid>
          </Grid>
        )}
      </Grid>

      <Grid item xs={12} lg={4} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, '& > *': { flexShrink: 0 }, '& > .MuiCard-root': { height: 'auto' } }}>
        {calendar && <Box id="my-schedule" sx={{ scrollMarginTop: 80 }}><PersonalCalendar data={calendar} view={scheduleView} onViewChange={onScheduleView} wide /></Box>}
        {data && (
          <Panel title="Age of open records" subtitle="Days since raised" sx={{ height: 'auto', flex: { lg: 1 } }}>
            <ColumnChart rows={aging} height={140} />
          </Panel>
        )}
      </Grid>
    </Grid>
  );
};

export default QmsInsightsSection;
