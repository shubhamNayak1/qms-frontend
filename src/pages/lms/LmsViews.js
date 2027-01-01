import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Grid, Typography, Button, LinearProgress, Chip, Avatar, ButtonBase,
} from '@mui/material';
import {
  ErrorOutline as OverdueIcon, Schedule as SoonIcon, TaskAlt as DoneIcon, PlayCircleOutline as TodoIcon,
  WorkspacePremiumOutlined as CertIcon, Groups as TeamIcon, Speed as RateIcon, Quiz as QuizIcon,
  Assignment as ComplianceIcon, HourglassTop as ReviewIcon,
} from '@mui/icons-material';
import { KpiStrip, Panel, DueCell, EmptyState, Segmented, UI } from '../../components/ui';
import { BarList } from '../dashboard/charts';
import { ENROLLMENT_STATUS_LABELS, TRAINING_TYPE_LABELS } from './lmsConstants';

/*
 * LMS views (redesign, 2026-12-19). Each view answers one person's question:
 *   My training  — "what do I have to finish, and by when?"   (everyone)
 *   My team      — "is my department trained and on time?"    (HOD)
 *   Compliance   — "how compliant is the site, where are gaps?" (training / QA managers)
 */

const DONE = new Set(['COMPLETED', 'WAIVED']);
const CLOSED = new Set(['COMPLETED', 'WAIVED', 'CANCELLED', 'EXPIRED', 'RETRAINING']);   // expired, retraining: replaced by a new one
const todayIso = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 864e5);
const fmt = (v) => (v ? new Date(String(v).length <= 10 ? `${v}T00:00:00` : v)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/** Due-date meta in the shape DueCell expects. */
export const dueMeta = (dueDate, status) => {
  if (!dueDate) return null;
  const open = !CLOSED.has(status);
  const daysLeft = daysBetween(todayIso(), String(dueDate).slice(0, 10));
  return { deadline: String(dueDate).slice(0, 10), open, daysLeft, overdue: open && daysLeft < 0 };
};

const ProgressBar = ({ value }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 110 }}>
    <LinearProgress variant="determinate" value={value || 0}
                    sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: '#EEF1F6',
                          '& .MuiLinearProgress-bar': { borderRadius: 3, bgcolor: value === 100 ? UI.good : UI.series1 } }} />
    <Typography variant="caption" color="text.secondary" sx={{ width: 32, textAlign: 'right' }}>{value || 0}%</Typography>
  </Box>
);

const StatusText = ({ status }) => {
  const label = ENROLLMENT_STATUS_LABELS[status] || status;
  const tone = status?.startsWith('PENDING') ? '#92400E' : status === 'IN_PROGRESS' ? '#1E40AF'
    : DONE.has(status) ? '#065F46' : '#374151';
  const bg = status?.startsWith('PENDING') ? '#FEF3C7' : status === 'IN_PROGRESS' ? '#DBEAFE'
    : DONE.has(status) ? '#D1FAE5' : '#F3F4F6';
  return <Chip size="small" label={label} sx={{ bgcolor: bg, color: tone, fontWeight: 600, borderRadius: 1 }} />;
};

/** One training assignment as a row: what, status, progress, due, next step. */
const TrainingRow = ({ e, onOpenCompliance, onOpenExam, onOpenMaterials, onAskCheck, onCoach, showPerson }) => {
  const meta = dueMeta(e.dueDate, e.status);
  const progress = e.progress ?? e.progressPercent ?? 0;
  const waiting = ['ALLOCATED', 'ENROLLED'].includes(e.status);
  const toStudy = (waiting && (e.selfPaced || e.materials > 0)) || (e.status === 'IN_PROGRESS' && e.materials > 0 && progress < 100);
  // After a failed exam there may be attempts left; the exam window says so.
  const examReady = e.examEnabled && !toStudy && !e.coachingOpen && !e.examPassed && (e.status === 'IN_PROGRESS' || (e.status === 'FAILED' && e.lastScore != null));
  const complianceActive = ['IN_PROGRESS', 'PENDING_REVIEW', 'PENDING_HR_REVIEW', 'PENDING_QA_APPROVAL'].includes(e.status);
  const askReady = e.onTheJob && e.status === 'IN_PROGRESS' && !toStudy && !e.coachingOpen && (!e.examEnabled || e.examPassed);
  const hasActions = !!(onOpenCompliance || onOpenExam);
  const cols = (showPerson ? 'minmax(150px, 1fr) minmax(0, 1.8fr) 140px 140px 120px' : 'minmax(0, 2fr) 150px 150px 120px')
    + (hasActions ? ' 150px' : '');
  return (
    <Box sx={{ display: 'grid', alignItems: 'center', gap: 1.5, px: 2, py: 1.4,
               gridTemplateColumns: { xs: '1fr', md: cols },
               borderBottom: '1px solid #F1F3F7', boxShadow: meta?.overdue ? `inset 3px 0 0 ${UI.critical}` : 'none',
               '&:last-of-type': { borderBottom: 'none' } }}>
      {showPerson && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Avatar sx={{ width: 28, height: 28, fontSize: 12, bgcolor: '#E8F0FE', color: '#1565C0' }}>
            {(e.userName || '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}
          </Avatar>
          <Typography variant="body2" fontWeight={600} noWrap>{e.userName}</Typography>
        </Box>
      )}
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600} title={e.programTitle}
                    sx={{ whiteSpace: { xs: 'normal', md: 'nowrap' }, overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.programTitle}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          <Box component="span" sx={{ fontFamily: 'monospace' }}>{e.programCode}</Box>
          {e.trainingType && ` · ${TRAINING_TYPE_LABELS[e.trainingType] || e.trainingType}`}
          {e.onTheJob && ' · On the job'}
          {e.mandatory && ' · Mandatory'}
        </Typography>
        {e.onTheJob && e.status === 'PENDING_REVIEW' && <Typography variant="caption" component="div" sx={{ color: UI.warning, fontWeight: 700 }}>Waits for the practical check</Typography>}
        {e.coachingOpen && (
          <Typography variant="caption" component="div" sx={{ color: UI.warning, fontWeight: 700 }}>
            One-to-one session needed before the exam
            {onCoach && <Button size="small" sx={{ ml: 1, py: 0 }} onClick={() => onCoach(e)}>Write it down</Button>}
          </Typography>
        )}
      </Box>
      <Box sx={{ display: { xs: 'none', md: 'block' } }}><StatusText status={e.status} /></Box>
      <Box sx={{ display: { xs: 'none', md: 'block' } }}><ProgressBar value={e.progress ?? e.progressPercent} /></Box>
      <Box sx={{ display: { xs: 'none', md: 'block' } }}><DueCell meta={meta} /></Box>
      <Box sx={{ display: { xs: 'flex', md: hasActions ? 'flex' : 'none' }, gap: 0.75, alignItems: 'center',
                 justifyContent: { xs: 'space-between', md: 'flex-end' }, flexDirection: { xs: 'row-reverse', md: 'row' } }}>
        {toStudy && onOpenMaterials && (
          <Button size="small" variant="contained" startIcon={<TodoIcon />} onClick={() => onOpenMaterials(e.id)}>{waiting && e.selfPaced ? 'Start' : 'Study'}</Button>
        )}
        {examReady && onOpenExam && (
          <Button size="small" variant="contained" startIcon={<QuizIcon />} onClick={() => onOpenExam(e)}>Take exam</Button>
        )}
        {askReady && onAskCheck && <Button size="small" variant="contained" onClick={() => onAskCheck(e)}>Ask for the check</Button>}
        {complianceActive && !e.onTheJob && onOpenCompliance && (
          <Button size="small" variant="outlined" startIcon={<ComplianceIcon />} onClick={() => onOpenCompliance(e.id)}>
            {e.status === 'IN_PROGRESS' ? 'Mark complete' : 'Review'}
          </Button>
        )}
        <Box sx={{ display: { xs: 'block', md: 'none' } }}><DueCell meta={meta} /></Box>
      </Box>
    </Box>
  );
};

const Section = ({ title, tone, count, children }) => (
  <Box sx={{ mb: 0.5 }}>
    <Box sx={{ px: 2, py: 1, bgcolor: '#FAFBFD', borderTop: '1px solid #F1F3F7', borderBottom: '1px solid #F1F3F7',
               display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography variant="overline" sx={{ fontWeight: 700, letterSpacing: '.08em', color: tone || 'text.secondary', lineHeight: 1.6 }}>
        {title}
      </Typography>
      <Typography variant="caption" color="text.secondary">{count}</Typography>
    </Box>
    {children}
  </Box>
);

/* ── My training ─────────────────────────────────────────────────────── */

export const MyTrainingView = ({ enrollments, certificates, onOpenCompliance, onOpenExam, onOpenMaterials, onAskCheck, onDownloadCertificate }) => {
  const [show, setShow] = useState('todo');
  const today = todayIso();
  const list = (enrollments || []).filter((e) => !['CANCELLED', 'EXPIRED', 'RETRAINING'].includes(e.status));
  const open = list.filter((e) => !DONE.has(e.status));
  const overdue = open.filter((e) => dueMeta(e.dueDate, e.status)?.overdue);
  const soon = open.filter((e) => { const m = dueMeta(e.dueDate, e.status); return m && !m.overdue && m.daysLeft <= 14; });
  const later = open.filter((e) => !overdue.includes(e) && !soon.includes(e));
  const done = list.filter((e) => DONE.has(e.status))
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
  const year = today.slice(0, 4);
  const doneThisYear = done.filter((e) => String(e.completedAt || '').startsWith(year)).length;
  const certs = Array.isArray(certificates) ? certificates : [];
  const activeCerts = certs.filter((c) => c.status === 'ACTIVE');
  const expiring = activeCerts.filter((c) => c.expiryDate && daysBetween(today, c.expiryDate) <= 60);
  const rate = list.length ? Math.round((done.length / list.length) * 100) : null;

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <KpiStrip
          title="My training"
          caption={rate == null ? 'Nothing assigned yet' : `${rate}% of your assigned training is complete`}
          items={[
            { key: 'todo', icon: <TodoIcon />, label: 'To do', value: open.length, tone: '#1565C0',
              note: 'not finished yet', onClick: () => setShow('todo'), active: show === 'todo' },
            { key: 'overdue', icon: <OverdueIcon />, label: 'Overdue', value: overdue.length, tone: UI.critical,
              note: overdue.length ? 'past the due date' : 'nothing late', onClick: () => setShow('todo') },
            { key: 'soon', icon: <SoonIcon />, label: 'Due in 14 days', value: soon.length, tone: UI.warning, note: 'coming up' },
            { key: 'done', icon: <DoneIcon />, label: `Done in ${year}`, value: doneThisYear,
              note: `${done.length} completed in total`, onClick: () => setShow('done'), active: show === 'done' },
            { key: 'certs', icon: <CertIcon />, label: 'Certificates', value: activeCerts.length,
              note: expiring.length ? `${expiring.length} expiring in 60 days` : 'all current',
              onClick: () => setShow('certs'), active: show === 'certs' },
          ]}
        />
      </Box>

      <Panel bodySx={{ px: 0, pt: 2, pb: 0 }}
             title={<Box sx={{ px: 2.5 }}>
               <Segmented size="sm" value={show} onChange={setShow} ariaLabel="Training list"
                          options={[
                            { value: 'todo', label: 'To do', count: open.length, tone: overdue.length ? 'alert' : undefined },
                            { value: 'done', label: 'Completed', count: done.length },
                            { value: 'certs', label: 'Certificates', count: certs.length },
                          ]} />
             </Box>}>
        {show === 'todo' && (open.length === 0 ? (
          <EmptyState icon={<DoneIcon />} title="You're all caught up" text="No training is waiting for you. New assignments will appear here." />
        ) : (
          <>
            {overdue.length > 0 && <Section title="Overdue" tone={UI.critical} count={overdue.length}>
              {overdue.map((e) => <TrainingRow key={e.id} e={e} onOpenCompliance={onOpenCompliance} onOpenExam={onOpenExam} onOpenMaterials={onOpenMaterials} onAskCheck={onAskCheck} />)}
            </Section>}
            {soon.length > 0 && <Section title="Due in the next 14 days" tone={UI.warning} count={soon.length}>
              {soon.map((e) => <TrainingRow key={e.id} e={e} onOpenCompliance={onOpenCompliance} onOpenExam={onOpenExam} onOpenMaterials={onOpenMaterials} onAskCheck={onAskCheck} />)}
            </Section>}
            {later.length > 0 && <Section title="Later" count={later.length}>
              {later.map((e) => <TrainingRow key={e.id} e={e} onOpenCompliance={onOpenCompliance} onOpenExam={onOpenExam} onOpenMaterials={onOpenMaterials} onAskCheck={onAskCheck} />)}
            </Section>}
          </>
        ))}
        {show === 'done' && (done.length === 0 ? (
          <EmptyState icon={<TodoIcon />} title="Nothing completed yet" text="Training you finish is listed here with your score." />
        ) : done.map((e) => (
          <Box key={e.id} sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1.4, borderTop: '1px solid #F1F3F7' }}>
            <DoneIcon sx={{ color: UI.good }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600} noWrap>{e.programTitle}</Typography>
              <Typography variant="caption" color="text.secondary">
                <Box component="span" sx={{ fontFamily: 'monospace' }}>{e.programCode}</Box> · {ENROLLMENT_STATUS_LABELS[e.status]} {fmt(e.completedAt)}
              </Typography>
            </Box>
            {e.lastScore != null && <Typography variant="body2" fontWeight={700}>{Math.round(e.lastScore)}%</Typography>}
          </Box>
        )))}
        {show === 'certs' && (certs.length === 0 ? (
          <EmptyState icon={<CertIcon />} title="No certificates yet" text="A certificate is issued when you complete training that has one." />
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 1.5, p: 2 }}>
            {certs.map((c) => {
              const left = c.expiryDate ? daysBetween(today, c.expiryDate) : null;
              const warn = c.status === 'ACTIVE' && left != null && left <= 60;
              return (
                <Box key={c.id} sx={{ p: 1.75, border: '1px solid', borderColor: warn ? '#FDE68A' : '#EEF0F4', borderRadius: '12px',
                                      bgcolor: warn ? '#FFFBEB' : '#FAFBFD', display: 'flex', gap: 1.5 }}>
                  <CertIcon sx={{ color: c.status === 'ACTIVE' ? '#B45309' : 'text.disabled', fontSize: 30 }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={700} noWrap title={c.programTitle}>{c.programTitle}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ fontFamily: 'monospace' }}>{c.certificateNumber}</Typography>
                    <Typography variant="caption" component="div" sx={{ mt: 0.5, color: warn ? UI.warning : 'text.secondary', fontWeight: warn ? 700 : 400 }}>
                      Issued {fmt(c.issuedDate)} · {c.expiryDate ? (left < 0 ? `Expired ${fmt(c.expiryDate)}` : `Valid until ${fmt(c.expiryDate)}`) : 'No expiry'}
                    </Typography>
                    <Button size="small" sx={{ mt: 0.5, ml: -0.5 }} onClick={() => onDownloadCertificate(c)}>Download PDF</Button>
                  </Box>
                </Box>
              );
            })}
          </Box>
        ))}
      </Panel>
    </>
  );
};

/* ── My team (HOD) ───────────────────────────────────────────────────── */

export const TeamTrainingView = ({ data, onCoach, onRecord }) => {
  const [member, setMember] = useState(null);
  const members = data?.members || [];
  const items = data?.items || [];
  const assigned = members.reduce((s, m) => s + m.assigned, 0);
  const completed = members.reduce((s, m) => s + m.completed, 0);
  const overdue = members.reduce((s, m) => s + m.overdue, 0);
  const dueSoon = members.reduce((s, m) => s + m.dueSoon, 0);
  const rate = assigned ? Math.round((completed / assigned) * 100) : null;
  const behind = members.filter((m) => m.overdue > 0).length;
  const shown = member ? items.filter((i) => i.userId === member) : items;

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <KpiStrip
          title="My team's training"
          caption={`${members.length} team member${members.length === 1 ? '' : 's'}`}
          items={[
            { key: 'rate', icon: <RateIcon />, label: 'Team compliance', value: rate == null ? '—' : `${rate}%`,
              note: `${completed} of ${assigned} assignments done` },
            { key: 'overdue', icon: <OverdueIcon />, label: 'Overdue', value: overdue, tone: UI.critical,
              note: behind ? `${behind} member${behind === 1 ? '' : 's'} behind` : 'everyone on time' },
            { key: 'soon', icon: <SoonIcon />, label: 'Due in 14 days', value: dueSoon, tone: UI.warning, note: 'coming up' },
            { key: 'open', icon: <TodoIcon />, label: 'Open assignments', value: items.length, note: 'not yet finished' },
          ]}
        />
      </Box>
      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={4}>
          <Panel title="Team members" subtitle="Click a person to see their open training">
            {members.length === 0 ? (
              <EmptyState icon={<TeamIcon />} title="No team members" text="Nobody else is assigned to the department you head." />
            ) : members.map((m) => {
              const pct = m.compliance == null ? null : Math.round(m.compliance);
              const sel = member === m.id;
              return (
                <ButtonBase key={m.id} onClick={() => setMember(sel ? null : m.id)}
                            sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, borderRadius: 2, textAlign: 'left',
                                  bgcolor: sel ? '#EFF5FF' : 'transparent', '&:hover': { bgcolor: sel ? '#EFF5FF' : UI.subtle } }}>
                  <Avatar sx={{ width: 34, height: 34, fontSize: 13, bgcolor: '#E8F0FE', color: '#1565C0' }}>
                    {m.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="body2" fontWeight={700} noWrap>{m.name}</Typography>
                      <Typography variant="body2" fontWeight={700}>{pct == null ? '—' : `${pct}%`}</Typography>
                    </Box>
                    <LinearProgress variant="determinate" value={pct || 0}
                                    sx={{ height: 6, borderRadius: 3, my: 0.5, bgcolor: '#EEF1F6',
                                          '& .MuiLinearProgress-bar': { borderRadius: 3, bgcolor: UI.series1 } }} />
                    <Typography variant="caption" color="text.secondary" component="div">
                      {m.completed}/{m.assigned} done
                      {m.overdue > 0 && <Box component="span" sx={{ color: UI.critical, fontWeight: 700 }}> · {m.overdue} overdue</Box>}
                      {m.dueSoon > 0 && <Box component="span" sx={{ color: UI.warning, fontWeight: 700 }}> · {m.dueSoon} due soon</Box>}
                    </Typography>
                  </Box>
                </ButtonBase>
              );
            })}
          </Panel>
        </Grid>
        <Grid item xs={12} lg={8}>
          <Panel bodySx={{ px: 0, pb: 0 }}
                 title={<Typography variant="h6" sx={{ px: 2.5, lineHeight: 1.2 }}>{member ? `${members.find((m) => m.id === member)?.name}'s open training` : 'Open training across the team'}</Typography>}
                 subtitle={<Box sx={{ px: 2.5 }}>Overdue first, then by due date</Box>}
                 action={member ? <Box sx={{ pr: 2 }}><Button size="small" onClick={() => onRecord(members.find((m) => m.id === member))}>Training record</Button><Button size="small" onClick={() => setMember(null)}>Whole team</Button></Box> : null}>
            {shown.length === 0 ? (
              <EmptyState icon={<DoneIcon />} title="Nothing open" text="All assigned training is complete." />
            ) : shown.map((e) => <TrainingRow key={e.id} e={e} showPerson onCoach={onCoach} />)}
          </Panel>
        </Grid>
      </Grid>
    </>
  );
};

/* ── Compliance overview (managers) ──────────────────────────────────── */

export const ComplianceOverview = ({ dash: d, pendingCount, onShowPending }) => {
  const depts = useMemo(() => Object.entries(d?.complianceByDepartment || {})
    .map(([label, value]) => ({ label, value: Math.round(value) })).sort((a, b) => a.value - b.value), [d]);
  const programs = (d?.lowestCompliancePrograms || []).map((p) => ({
    label: p.programTitle, value: Math.round(p.complianceRate), note: `${p.completed}/${p.totalAssigned}`,
  }));
  const [listTab, setListTab] = useState('overdue');
  useEffect(() => { if (d && !(d.overdueEnrollments || []).length) setListTab('soon'); }, [d]);
  if (!d) return null;
  const rate = Math.round(d.overallComplianceRate || 0);
  const openCount = (d.allocatedCount || 0) + (d.inProgressCount || 0);
  const lists = {
    overdue: (d.overdueEnrollments || []),
    soon: (d.dueSoonEnrollments || []),
  };
  const certs = d.expiringSoonCertificates || [];

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <KpiStrip
          title="Site training compliance"
          caption="All departments"
          items={[
            { key: 'rate', icon: <RateIcon />, label: 'Compliance', value: `${rate}%`,
              tone: rate >= 90 ? UI.good : rate >= 70 ? UI.warning : UI.critical,
              note: `${d.completedCount + d.waivedCount} of ${d.totalEnrollments - d.cancelledCount} assignments` },
            { key: 'overdue', icon: <OverdueIcon />, label: 'Overdue', value: d.overdueCount, tone: UI.critical,
              note: 'past the due date', onClick: () => setListTab('overdue'), active: listTab === 'overdue' },
            { key: 'soon', icon: <SoonIcon />, label: 'Due soon', value: lists.soon.length, tone: UI.warning,
              note: 'coming up', onClick: () => setListTab('soon'), active: listTab === 'soon' },
            { key: 'open', icon: <TodoIcon />, label: 'In progress', value: openCount, note: `${d.allocatedCount} not started yet` },
            { key: 'review', icon: <ReviewIcon />, label: 'Awaiting review', value: pendingCount ?? '—',
              note: 'records to check', onClick: onShowPending },
            { key: 'certs', icon: <CertIcon />, label: 'Certificates', value: d.activeCertificates,
              note: certs.length ? `${certs.length} expiring soon` : `active · ${d.expiredCertificates} lapsed` },
          ]}
        />
      </Box>
      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid item xs={12} md={6} lg={4}>
          <Panel title="Compliance by department" subtitle="Completed or waived, out of all assigned">
            <BarList rows={depts} max={100} suffix="%" emptyText="No assignments yet." />
          </Panel>
        </Grid>
        <Grid item xs={12} md={6} lg={4}>
          <Panel title="Programs needing attention" subtitle="Lowest completion first">
            <BarList rows={programs} max={100} suffix="%" color={UI.series2} emptyText="No programs with assignments." />
          </Panel>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Panel title="Certificates expiring soon" subtitle="Plan refresher training before these lapse">
            {certs.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No certificates expire in the warning window.</Typography>
            ) : certs.slice(0, 6).map((c) => (
              <Box key={c.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75 }}>
                <CertIcon sx={{ color: '#B45309', fontSize: 20 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={600} noWrap>{c.userName}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">{c.programTitle}</Typography>
                </Box>
                <Typography variant="caption" fontWeight={700} sx={{ color: UI.warning, whiteSpace: 'nowrap' }}>{fmt(c.expiryDate)}</Typography>
              </Box>
            ))}
          </Panel>
        </Grid>
      </Grid>
      <Panel bodySx={{ px: 0, pb: 0 }}
             title={<Box sx={{ px: 2.5 }}>
               <Segmented size="sm" value={listTab} onChange={setListTab} ariaLabel="Attention list"
                          options={[
                            { value: 'overdue', label: 'Overdue', count: lists.overdue.length, tone: 'alert' },
                            { value: 'soon', label: 'Due soon', count: lists.soon.length },
                          ]} />
             </Box>}>
        {lists[listTab].length === 0 ? (
          <EmptyState icon={<DoneIcon />} title={listTab === 'overdue' ? 'Nothing overdue' : 'Nothing due soon'} />
        ) : lists[listTab].map((e) => (
          <TrainingRow key={e.id} showPerson
                       e={{ ...e, progress: e.progressPercent, mandatory: false }} />
        ))}
      </Panel>
    </>
  );
};

export { fmt as formatLmsDate };
