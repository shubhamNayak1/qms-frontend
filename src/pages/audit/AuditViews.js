import React from 'react';
import { Box, Card, Grid, Typography, Chip } from '@mui/material';
import {
  EventNote as PlannedIcon, PlayCircleOutline as ProgressIcon, ErrorOutline as OverdueIcon,
  TaskAlt as DoneIcon, ReportProblemOutlined as FindingIcon, Login as LoginIcon, GppMaybeOutlined as FailIcon,
  EditNoteOutlined as ChangeIcon, HowToRegOutlined as SignIcon, Timeline as EventsIcon, CheckCircleOutline as SuccessIcon,
} from '@mui/icons-material';
import { Kpi, KpiStrip, Panel, EmptyState, UI, KpiSkeleton, BarsSkeleton } from '../../components/ui';
import { BarList } from '../dashboard/charts';

/*
 * Audit page views (redesign 2026-12-19):
 *   Audit programme — the site's planned GMP audits: what is coming, what is
 *                     late to start, and what this year's audits found.
 *   Activity trail  — the 21 CFR Part 11 system audit trail.
 */

export const AUDIT_TYPE_META = {
  INTERNAL:   { label: 'Internal',            bg: '#E8F0FE', fg: '#1E40AF' },
  EXTERNAL:   { label: 'Customer / external', bg: '#F3E8FF', fg: '#6B21A8' },
  SUPPLIER:   { label: 'Supplier',            bg: '#FFF4E5', fg: '#9A3412' },
  REGULATORY: { label: 'Regulatory',          bg: '#FEE2E2', fg: '#991B1B' },
};
export const AUDIT_STATUS_STYLE = {
  PLANNED:     { label: 'Planned',     bg: '#F3F4F6', fg: '#374151' },
  IN_PROGRESS: { label: 'In progress', bg: '#DBEAFE', fg: '#1E40AF' },
  COMPLETED:   { label: 'Completed',   bg: '#D1FAE5', fg: '#065F46' },
  CANCELLED:   { label: 'Cancelled',   bg: '#F3F4F6', fg: '#6B7280' },
};

export const TypeChip = ({ type }) => {
  const m = AUDIT_TYPE_META[type] || { label: type, bg: '#F3F4F6', fg: '#374151' };
  return <Chip size="small" label={m.label} sx={{ bgcolor: m.bg, color: m.fg, fontWeight: 600, borderRadius: 1 }} />;
};
export const AuditStatusChip = ({ status }) => {
  const m = AUDIT_STATUS_STYLE[status] || { label: status, bg: '#F3F4F6', fg: '#374151' };
  return <Chip size="small" label={m.label} sx={{ bgcolor: m.bg, color: m.fg, fontWeight: 600, borderRadius: 1 }} />;
};

const todayIso = () => new Date().toISOString().slice(0, 10);
const daysFrom = (iso) => Math.round((new Date(`${iso}T00:00:00`) - new Date(`${todayIso()}T00:00:00`)) / 864e5);
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? 0 : Number(v));
const monthKey = (iso) => iso.slice(0, 7);
const monthTitle = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

const CalendarRow = ({ a, onOpen, note, accent }) => {
  const d = new Date(`${a.scheduledDate}T00:00:00`);
  return (
    <Box onClick={onOpen ? () => onOpen(a) : undefined}
         sx={{ display: 'grid', gridTemplateColumns: '52px minmax(0,1fr) auto', gap: 1.5, alignItems: 'center',
               px: 2.5, py: 1.25, borderTop: '1px solid #F1F3F7', cursor: onOpen ? 'pointer' : 'default',
               boxShadow: accent ? `inset 3px 0 0 ${accent}` : 'none', '&:hover': onOpen ? { bgcolor: '#FAFBFD' } : {} }}>
      <Box sx={{ textAlign: 'center', borderRadius: '10px', border: '1px solid #EEF0F4', py: 0.5, bgcolor: 'background.paper' }}>
        <Typography sx={{ fontSize: 10, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', lineHeight: 1.4 }}>
          {d.toLocaleDateString('en-GB', { month: 'short' })}
        </Typography>
        <Typography sx={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{d.getDate()}</Typography>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600} noWrap title={a.title}>{a.title}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {a.leadAuditorName ? `Lead ${a.leadAuditorName}` : 'No lead auditor'}{a.scope ? ` · ${a.scope}` : ''}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.5 }}>
        <TypeChip type={a.auditType} />
        {note}
      </Box>
    </Box>
  );
};

/* ── Audit programme overview ────────────────────────────────────────── */

export const AuditProgramme = ({ audits, onFilter, onOpen }) => {
  // null = still loading: show the programme's shape, not zeros.
  if (audits == null) {
    return (
      <>
        <Box sx={{ mb: 2.5 }}><KpiStrip title="Audit programme" loading loadingCount={5} /></Box>
        <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
          <Grid item xs={12} lg={7}><Panel title="Audit calendar" loading loadingRows={6} /></Grid>
          <Grid item xs={12} lg={5}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              <Panel title="Audits by type" loading loadingRows={3} sx={{ height: 'auto' }} />
              <Panel title="What audits found" loading loadingRows={3} sx={{ height: 'auto' }} />
            </Box>
          </Grid>
        </Grid>
      </>
    );
  }
  const live = (audits || []).filter((a) => !a.disabled && a.status !== 'CANCELLED');
  const year = todayIso().slice(0, 4);
  const startLate = live.filter((a) => a.status === 'PLANNED' && daysFrom(a.scheduledDate) < 0);
  const inProgress = live.filter((a) => a.status === 'IN_PROGRESS');
  const upcoming = live.filter((a) => a.status === 'PLANNED' && daysFrom(a.scheduledDate) >= 0)
    .sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate));
  const next90 = upcoming.filter((a) => daysFrom(a.scheduledDate) <= 90);
  const doneThisYear = live.filter((a) => a.status === 'COMPLETED' && String(a.completedDate || a.scheduledDate).startsWith(year));
  const findings = doneThisYear.reduce((s, a) => s + num(a.findings), 0);
  const observations = doneThisYear.reduce((s, a) => s + num(a.observations), 0);

  // Calendar: what needs attention now, then the next six months by month.
  const horizon = upcoming.filter((a) => daysFrom(a.scheduledDate) <= 183);
  const byMonth = horizon.reduce((m, a) => { (m[monthKey(a.scheduledDate)] ||= []).push(a); return m; }, {});
  const typeRows = Object.keys(AUDIT_TYPE_META).map((t) => ({
    label: AUDIT_TYPE_META[t].label,
    value: live.filter((a) => a.auditType === t && String(a.scheduledDate).startsWith(year)).length,
  })).filter((r) => r.value > 0);
  const findingRows = doneThisYear
    .map((a) => ({ label: a.title, value: num(a.findings), note: `${num(a.observations)} obs.`, color: UI.series2 }))
    .sort((x, y) => y.value - x.value);

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <KpiStrip
          title="Audit programme"
          caption={`${live.length} audits on the plan`}
          items={[
            { key: 'next', icon: <PlannedIcon />, label: 'Next 90 days', value: next90.length,
              note: next90[0] ? `next on ${new Date(`${next90[0].scheduledDate}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}` : 'nothing planned',
              onClick: () => onFilter('PLANNED') },
            { key: 'prog', icon: <ProgressIcon />, label: 'In progress', value: inProgress.length, tone: '#1565C0',
              note: 'fieldwork under way', onClick: () => onFilter('IN_PROGRESS') },
            { key: 'late', icon: <OverdueIcon />, label: 'Late to start', value: startLate.length, tone: UI.critical,
              note: startLate.length ? 'planned date has passed' : 'all on schedule', onClick: () => onFilter('PLANNED') },
            { key: 'done', icon: <DoneIcon />, label: `Completed in ${year}`, value: doneThisYear.length,
              note: 'closed out', onClick: () => onFilter('COMPLETED') },
            { key: 'find', icon: <FindingIcon />, label: `Findings in ${year}`, value: findings, tone: findings ? UI.warning : undefined,
              note: `${observations} observations` },
          ]}
        />
      </Box>

      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid item xs={12} lg={7}>
          {/* The calendar matches the height of the two cards beside it and
              scrolls inside; on narrower screens it gets a fixed height. */}
          <Box sx={{ position: 'relative', height: { lg: '100%' }, minHeight: { lg: 380 } }}>
          <Card sx={{ display: 'flex', flexDirection: 'column',
                      position: { lg: 'absolute' }, inset: { lg: 0 }, height: { xs: 520, lg: 'auto' } }}>
            <Box sx={{ px: 2.5, pt: 2.25, pb: 1.25, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="h6" sx={{ lineHeight: 1.2 }}>Audit calendar</Typography>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>
                What needs attention now, then the next six months
              </Typography>
            </Box>
            <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pb: 1,
                       // Month headings stay pinned while the list scrolls.
                       '& .cal-heading': { position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper',
                                           borderBottom: 1, borderColor: '#EEF0F4' } }}>
            {startLate.length + inProgress.length + horizon.length === 0 && (
              <EmptyState icon={<PlannedIcon />} title="Nothing scheduled" text="Use “Schedule audit” to plan the next one." />
            )}
            {(startLate.length > 0 || inProgress.length > 0) && (
              <Box>
                <Typography variant="overline" className="cal-heading" sx={{ display: 'block', px: 2.5, pt: 1, fontWeight: 700, letterSpacing: '.08em', color: UI.critical }}>
                  Now
                </Typography>
                {startLate.map((a) => (
                  <CalendarRow key={a.id} a={a} onOpen={onOpen} accent={UI.critical}
                               note={<Typography variant="caption" sx={{ color: UI.critical, fontWeight: 700 }}>
                                 {-daysFrom(a.scheduledDate)} days late to start</Typography>} />
                ))}
                {inProgress.map((a) => (
                  <CalendarRow key={a.id} a={a} onOpen={onOpen}
                               note={<Typography variant="caption" sx={{ color: '#1E40AF', fontWeight: 700 }}>In progress</Typography>} />
                ))}
              </Box>
            )}
            {Object.keys(byMonth).sort().map((ym) => (
              <Box key={ym}>
                <Typography variant="overline" className="cal-heading" sx={{ display: 'block', px: 2.5, pt: 1, fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary' }}>
                  {monthTitle(ym)}
                </Typography>
                {byMonth[ym].map((a) => {
                  const d = daysFrom(a.scheduledDate);
                  return (
                    <CalendarRow key={a.id} a={a} onOpen={onOpen}
                                 note={<Typography variant="caption" sx={{ color: d <= 14 ? UI.warning : 'text.secondary', fontWeight: d <= 14 ? 700 : 500 }}>
                                   {d === 0 ? 'Today' : `In ${d} days`}</Typography>} />
                  );
                })}
              </Box>
            ))}
            </Box>
          </Card>
          </Box>
        </Grid>
        <Grid item xs={12} lg={5}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, height: '100%' }}>
            <Panel title={`Audits in ${year} by type`} sx={{ height: 'auto' }}>
              <BarList rows={typeRows} emptyText="No audits planned this year." />
            </Panel>
            <Panel title={`What ${year}'s audits found`} subtitle="Findings per completed audit; observations alongside"
                   sx={{ height: 'auto', flex: 1 }}>
              <BarList rows={findingRows} emptyText="No audits completed this year yet." />
            </Panel>
          </Box>
        </Grid>
      </Grid>
    </>
  );
};

/* ── Activity trail summary ──────────────────────────────────────────── */

export const TrailSummary = ({ stats }) => {
  // null = still loading (placeholder); false = stats unavailable (hide).
  if (stats === null) {
    return (
      <Card sx={{ mb: 2.5 }} aria-busy="true">
        <Box sx={{ px: 2.5, pt: 2, pb: 0.5 }}><Typography variant="h6">Last 30 days</Typography></Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(0, 2fr)' } }}>
          <Box sx={{ p: 0.75, display: 'grid', gap: 0.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' } }}>
            {Array.from({ length: 6 }).map((_, i) => <KpiSkeleton key={i} />)}
          </Box>
          <Box sx={{ px: 2.5, py: 2, borderLeft: { md: 1 }, borderTop: { xs: 1, md: 0 }, borderColor: 'divider' }}>
            <BarsSkeleton rows={5} />
          </Box>
        </Box>
      </Card>
    );
  }
  if (!stats) return null;
  const a = stats.actionBreakdown || {};
  const changes = (a.CREATE || 0) + (a.UPDATE || 0) + (a.DELETE || 0) + (a.UPLOAD || 0);
  const decisions = (a.APPROVE || 0) + (a.REJECT || 0) + (a.SUBMIT || 0) + (a.CLOSE || 0) + (a.PUBLISH || 0);
  const modules = Object.entries(stats.moduleBreakdown || {})
    .map(([label, value]) => ({ label: label.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()), value }))
    .sort((x, y) => y.value - x.value).slice(0, 6);
  const successRate = stats.totalEvents ? Math.round((stats.successEvents / stats.totalEvents) * 1000) / 10 : null;
  const kpis = [
    { key: 'all', icon: <EventsIcon />, label: 'Events', value: stats.totalEvents, note: `${stats.failureEvents} failed` },
    { key: 'ok', icon: <SuccessIcon />, label: 'Success', value: successRate == null ? '—' : `${successRate}%`,
      tone: successRate != null && successRate < 95 ? UI.warning : undefined, note: `${stats.successEvents} succeeded` },
    { key: 'login', icon: <LoginIcon />, label: 'Sign-ins', value: stats.loginEvents, note: 'successful' },
    { key: 'fail', icon: <FailIcon />, label: 'Failed', value: stats.loginFailures,
      tone: stats.loginFailures ? UI.critical : undefined, note: stats.loginFailures ? 'sign-ins — check' : 'no failed sign-ins' },
    { key: 'chg', icon: <ChangeIcon />, label: 'Changes', value: changes, note: 'records edited' },
    { key: 'sig', icon: <SignIcon />, label: 'Decisions', value: decisions, note: 'sign-offs' },
  ];
  // One card, two halves: the numbers and the busiest areas always share a
  // height instead of sitting in two cards of different sizes.
  return (
    <Card sx={{ mb: 2.5 }}>
      <Box sx={{ px: 2.5, pt: 2, pb: 0.5, display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6">Last 30 days</Typography>
        <Typography variant="caption" color="text.secondary">
          Every action is recorded with who, when, what changed and from where
        </Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(0, 2fr)' } }}>
        <Box sx={{ p: 0.75, display: 'grid', gap: 0.5, alignContent: 'start',
                   gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          {kpis.map(({ key, ...k }) => <Kpi key={key} {...k} />)}
        </Box>
        <Box sx={{ px: 2.5, pt: { xs: 2, md: 1.5 }, pb: 2,
                   borderTop: { xs: 1, md: 0 }, borderLeft: { xs: 0, md: 1 }, borderColor: { xs: 'divider', md: 'divider' } }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', mb: 1.25 }}>
            <Typography variant="subtitle2" fontWeight={700}>Busiest areas</Typography>
            <Typography variant="caption" color="text.secondary">events</Typography>
          </Box>
          <BarList rows={modules} emptyText="No activity in this period." />
        </Box>
      </Box>
    </Card>
  );
};
