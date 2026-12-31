import React from 'react';
import { Box, Button, Card, Typography } from '@mui/material';
import { ArrowForward as GoIcon } from '@mui/icons-material';
import { UI } from '../../components/ui';

/*
 * "Across the system" — one row of equal cards (Documents, Training,
 * System) that replaces the older tiles and outlined boxes below the
 * insights. Each stat that used to be a dashboard tile keeps its tile key,
 * so the Admin → Dashboard tiles settings still hide it.
 */

const fmtDue = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—');

const Stat = ({ label, value, tone, note }) => (
  <Box sx={{ p: 1.5, minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary" fontWeight={700} noWrap component="div"
                sx={{ textTransform: 'uppercase', letterSpacing: '.04em', fontSize: 11 }}>
      {label}
    </Typography>
    <Typography sx={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, mt: 0.25, color: tone || 'text.primary' }}>
      {value}
    </Typography>
    {note && <Typography variant="caption" color="text.secondary" noWrap component="div">{note}</Typography>}
  </Box>
);

const SummaryCard = ({ title, caption, stats, children, onOpen, openLabel }) => (
  <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
    <Box sx={{ px: 2.5, pt: 2, pb: 0.5 }}>
      <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{title}</Typography>
      {caption && <Typography variant="caption" color="text.secondary" noWrap component="div">{caption}</Typography>}
    </Box>
    <Box sx={{ px: 1, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
               '& > *': { borderBottom: `1px solid ${UI.hairline}` },
               '& > *:nth-of-type(odd)': { borderRight: `1px solid ${UI.hairline}` } }}>
      {stats.map((s) => <Stat key={s.label} {...s} />)}
    </Box>
    <Box sx={{ flex: 1, px: 2.5, pt: 1.5 }}>{children}</Box>
    {onOpen && (
      <Box sx={{ px: 1.5, pb: 1.25, pt: 0.5 }}>
        <Button size="small" endIcon={<GoIcon sx={{ fontSize: 16 }} />} onClick={onOpen}>{openLabel}</Button>
      </Box>
    )}
  </Card>
);

const ModuleSummary = ({ dms, lms, auditStats, users, reports, hiddenTiles = [], columns = 3, navigate, routes }) => {
  const shown = (s) => !s.tile || !hiddenTiles.includes(s.tile);
  const pct = (v) => (v == null ? '—' : `${Number(v).toFixed(1)}%`);
  const cards = [];

  if (dms) {
    const expiring = dms.expiringSoon?.length ?? 0;
    cards.push(
      <SummaryCard key="dms" title="Documents" caption={`${dms.totalCount ?? 0} documents under control`}
                   onOpen={() => navigate(routes.DMS)} openLabel="Open documents"
                   stats={[
                     { label: 'Effective', value: dms.effectiveCount ?? 0, tile: 'documents' },
                     { label: 'In review', value: dms.underReviewCount ?? 0, tile: 'pendingReview',
                       tone: dms.underReviewCount ? UI.warning : undefined },
                     { label: 'Drafts', value: dms.draftCount ?? 0 },
                     { label: 'Expiring', value: expiring, tone: expiring ? UI.critical : undefined },
                   ].filter(shown)}>
        {(() => {
          // What's coming up: periodic reviews and expiries, soonest first.
          const items = [
            ...(dms.dueForReview || []).map((d) => ({ ...d, what: 'Review', on: d.reviewDate })),
            ...(dms.expiringSoon || []).map((d) => ({ ...d, what: 'Expires', on: d.expiryDate })),
          ].filter((d) => d.on).sort((a, b) => String(a.on).localeCompare(String(b.on)));
          if (items.length === 0) {
            return <Typography variant="caption" color="text.secondary">No reviews or expiries coming up.</Typography>;
          }
          return (
            <Box>
              <Typography variant="caption" fontWeight={700} color="text.secondary"
                          sx={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
                Coming up · {items.length}
              </Typography>
              {items.slice(0, 3).map((d) => (
                <Box key={`${d.what}-${d.id}`} sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.5,
                                                     borderBottom: `1px solid ${UI.hairline}` }}>
                  <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }} title={`${d.docNumber} — ${d.title}`}>
                    {d.title}
                    <Box component="span" sx={{ color: 'text.secondary' }}> · {d.what.toLowerCase()}</Box>
                  </Typography>
                  <Typography variant="caption" fontWeight={700}
                              sx={{ color: d.what === 'Expires' ? UI.critical : UI.warning, flexShrink: 0 }}>
                    {fmtDue(d.on)}
                  </Typography>
                </Box>
              ))}
              {items.length > 3 && (
                <Typography variant="caption" color="text.secondary" component="div" sx={{ pt: 0.5 }}>
                  and {items.length - 3} more
                </Typography>
              )}
            </Box>
          );
        })()}
      </SummaryCard>,
    );
  }

  if (lms) {
    const rate = (lms.activePrograms ?? 0) > 0 ? lms.overallComplianceRate : null;
    const due = lms.dueSoonEnrollments || [];
    cards.push(
      <SummaryCard key="lms" title="Training" caption={`${lms.activePrograms ?? 0} active programmes`}
                   onOpen={() => navigate(routes.LMS)} openLabel="Open training"
                   stats={[
                     { label: 'Compliance', value: pct(rate), tile: 'complianceRate',
                       tone: rate == null ? undefined : rate >= 80 ? UI.good : rate >= 50 ? UI.warning : UI.critical },
                     { label: 'Overdue', value: lms.overdueCount ?? 0, tone: lms.overdueCount ? UI.critical : undefined },
                     { label: 'In progress', value: lms.inProgressCount ?? 0 },
                     { label: 'Programmes', value: lms.activePrograms ?? 0, tile: 'activePrograms' },
                   ].filter(shown)}>
        {due.length > 0 && (
          <Box>
            <Typography variant="caption" fontWeight={700} color="text.secondary"
                        sx={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
              Due soon · {due.length}
            </Typography>
            {due.slice(0, 3).map((e) => (
              <Box key={e.id} sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.5,
                                    borderBottom: `1px solid ${UI.hairline}` }}>
                <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}
                            title={`${e.userName || ''} — ${e.programTitle || e.programCode || ''}`}>
                  {e.userName || `User #${e.userId}`}
                  <Box component="span" sx={{ color: 'text.secondary' }}> · {e.programTitle || e.programCode}</Box>
                </Typography>
                <Typography variant="caption" fontWeight={700} sx={{ color: UI.warning, flexShrink: 0 }}>
                  {fmtDue(e.dueDate)}
                </Typography>
              </Box>
            ))}
            {due.length > 3 && (
              <Typography variant="caption" color="text.secondary" component="div" sx={{ pt: 0.5 }}>
                and {due.length - 3} more
              </Typography>
            )}
          </Box>
        )}
      </SummaryCard>,
    );
  }

  if (auditStats || users || reports) {
    cards.push(
      <SummaryCard key="sys" title="System" caption="Users, and activity in the last 30 days"
                   onOpen={auditStats ? () => navigate(`${routes.AUDIT}?view=trail`) : undefined} openLabel="Open activity trail"
                   stats={[
                     users && { label: 'Users', value: users.totalElements ?? users.totalUsers ?? '—', tile: 'totalUsers' },
                     reports?.overallComplianceRate && { label: 'Compliance', value: pct(reports.overallComplianceRate),
                                  tile: 'overallCompliance' },
                     auditStats && { label: 'Events', value: auditStats.totalEvents ?? 0, tile: 'totalActions' },
                     auditStats && { label: 'Failed logins', value: auditStats.loginFailures ?? 0, tile: 'failedLogins',
                                     tone: auditStats.loginFailures ? UI.critical : undefined },
                     auditStats && { label: 'Sign-ins', value: auditStats.loginEvents ?? 0 },
                     auditStats && { label: 'Failed actions', value: auditStats.failureEvents ?? 0,
                                     tone: auditStats.failureEvents ? UI.warning : undefined },
                     auditStats?.totalEvents > 0 && !reports?.overallComplianceRate && {
                       label: 'Success rate', value: pct((auditStats.successEvents / auditStats.totalEvents) * 100) },
                   ].filter(Boolean).filter(shown)} />,
    );
  }

  if (cards.length === 0) return null;
  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="overline" sx={{ display: 'block', mb: 0.75, letterSpacing: '.08em', color: 'text.secondary', fontWeight: 700 }}>
        Across the system
      </Typography>
      <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'stretch',
                 gridTemplateColumns: { xs: '1fr', md: `repeat(${Math.min(cards.length, columns)}, minmax(0, 1fr))` },
                 // An odd card at the end of two columns takes the whole row.
                 ...(columns === 2 && cards.length === 3 && { '& > :last-child': { gridColumn: { md: '1 / -1' } } }) }}>
        {cards}
      </Box>
    </Box>
  );
};

export default ModuleSummary;
