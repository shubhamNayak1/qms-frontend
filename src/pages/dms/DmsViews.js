import React, { useState } from 'react';
import { Box, Grid, Typography, Button, ButtonBase, Chip, Tooltip, IconButton } from '@mui/material';
import {
  RateReviewOutlined as ReviewIcon, PublishOutlined as PublishIcon, EditNoteOutlined as DraftIcon,
  EventRepeat as PeriodicIcon, ErrorOutline as OverdueIcon, HourglassBottom as ExpiryIcon,
  TaskAlt as DoneIcon, Download as DownloadIcon, ChevronRight as OpenIcon, Description as DocIcon,
} from '@mui/icons-material';
import { KpiStrip, Panel, Segmented, EmptyState, UI } from '../../components/ui';
import { BarList, ColumnChart } from '../dashboard/charts';
import { categoryLabel } from './docTypes';

/*
 * Documents page views (redesign 2026-12-19):
 *   Control desk  — document control / QA: what is waiting on me, and is the
 *                   document set healthy (periodic reviews, expiry)?
 *   My documents  — documents I own: when each is next due for review.
 *   Library       — everyone: find and read the current effective version.
 */

export { categoryLabel };

export const STATUS_META = {
  DRAFT:        { label: 'Draft',        bg: '#F3F4F6', fg: '#374151' },
  UNDER_REVIEW: { label: 'In review',    bg: '#FEF3C7', fg: '#92400E' },
  APPROVED:     { label: 'Approved',     bg: '#DBEAFE', fg: '#1E40AF' },
  SCHEDULED:    { label: 'Scheduled',    bg: '#E0E7FF', fg: '#3730A3' },   // approved, effective date ahead
  EFFECTIVE:    { label: 'Effective',    bg: '#D1FAE5', fg: '#065F46' },
  REJECTED:     { label: 'Returned',     bg: '#FEE2E2', fg: '#991B1B' },
  OBSOLETE:     { label: 'Obsolete',     bg: '#F3F4F6', fg: '#6B7280' },
  WITHDRAWN:    { label: 'Withdrawn',    bg: '#F3F4F6', fg: '#6B7280' },
  SUPERSEDED:   { label: 'Superseded',   bg: '#F3F4F6', fg: '#6B7280' },
};

export const StatusChip = ({ status }) => {
  const m = STATUS_META[status] || { label: status, bg: '#F3F4F6', fg: '#374151' };
  return <Chip size="small" label={m.label} sx={{ bgcolor: m.bg, color: m.fg, fontWeight: 600, borderRadius: 1 }} />;
};

/** Periodic review date, worded for documents: late / soon / far off. */
export const ReviewCell = ({ date, daysLeft }) => {
  if (!date) return <Typography variant="caption" color="text.secondary">No review date</Typography>;
  const d = daysLeft;
  const line = (text, color, weight) => (
    <Typography variant="body2" sx={{ color, fontWeight: weight, whiteSpace: 'nowrap' }}>{text}</Typography>
  );
  return (
    <Box sx={{ whiteSpace: 'nowrap' }}>
      {d < 0 ? (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, color: UI.critical }}>
          <OverdueIcon sx={{ fontSize: 15 }} />{line(`Review ${-d} day${d === -1 ? '' : 's'} late`, UI.critical, 700)}
        </Box>
      ) : d <= 90
        ? line(d === 0 ? 'Review due today' : `Review in ${d} day${d === 1 ? '' : 's'}`, d <= 30 ? UI.warning : 'text.primary', d <= 30 ? 700 : 500)
        : <Typography variant="caption" color="text.secondary" component="div">Next review</Typography>}
      <Typography variant="caption" color="text.secondary" component="div">{fmt(date)}</Typography>
    </Box>
  );
};

const DocNo = ({ d }) => (
  <Typography variant="caption" color="text.secondary" component="div" noWrap>
    <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }}>{d.docNumber}</Box>
    {' · v'}{d.version} · {categoryLabel(d.category)}{d.department ? ` · ${d.department}` : ''}
  </Typography>
);

/**
 * One document as a row. `right` is the status / date column; the whole row
 * opens the document.
 */
const DocRow = ({ d, right, onOpen, accent, sub }) => (
  <ButtonBase onClick={() => onOpen(d.id)}
              sx={{ width: '100%', textAlign: 'left', display: 'grid', alignItems: 'center', gap: 1.5, px: 2.5, py: 1.4,
                    gridTemplateColumns: { xs: '1fr auto', sm: 'minmax(0,1fr) auto 20px' },
                    borderTop: '1px solid #F1F3F7', '&:hover': { bgcolor: '#FAFBFD' },
                    boxShadow: accent ? `inset 3px 0 0 ${accent}` : 'none' }}>
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" fontWeight={600} sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: { xs: 'normal', sm: 'nowrap' } }}>
        {d.title}
      </Typography>
      {sub || <DocNo d={d} />}
    </Box>
    <Box sx={{ textAlign: 'right' }}>{right}</Box>
    <OpenIcon sx={{ color: 'text.disabled', display: { xs: 'none', sm: 'block' } }} />
  </ButtonBase>
);

const Waiting = ({ days, verb }) => (
  <Box sx={{ whiteSpace: 'nowrap' }}>
    <Typography variant="body2" fontWeight={days >= 7 ? 700 : 500} sx={{ color: days >= 7 ? UI.warning : 'text.primary' }}>
      {days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'}`}
    </Typography>
    <Typography variant="caption" color="text.secondary">{verb}</Typography>
  </Box>
);

const fmt = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/* ── Control desk ─────────────────────────────────────────────────────── */

export const ControlDesk = ({ o, onOpen, onShowAll }) => {
  const queues = [
    o.canApprove && { value: 'review', label: 'My review', list: o.awaitingMyReview || [], tone: 'alert' },
    o.canPublish && { value: 'publish', label: 'Ready to publish', list: o.toPublish || [] },
    (o.scheduled || []).length > 0 && { value: 'scheduled', label: 'Scheduled', list: o.scheduled },
    { value: 'drafts', label: 'Drafts & returned', list: o.drafts || [] },
  ].filter(Boolean);
  const firstBusy = queues.find((q) => q.list.length)?.value || queues[0].value;
  const [queue, setQueue] = useState(firstBusy);
  const current = queues.find((q) => q.value === queue) || queues[0];
  const reviewList = o.periodicReview || [];
  const byCat = Object.entries(o.effectiveByCategory || {})
    .map(([k, v]) => ({ label: categoryLabel(k), value: v })).sort((a, b) => b.value - a.value);
  const ageRows = Object.entries(o.revisionAge || {}).map(([label, value]) => ({ label, value }));

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <KpiStrip
          title="Document control"
          caption={`${o.effectiveCount} effective documents`}
          items={[
            o.canApprove && { key: 'review', icon: <ReviewIcon />, label: 'Waiting on you', value: (o.awaitingMyReview || []).length,
              tone: (o.awaitingMyReview || []).length ? '#1565C0' : undefined, note: `${o.inReviewCount} in review overall`,
              onClick: () => setQueue('review'), active: queue === 'review' },
            o.canPublish && { key: 'publish', icon: <PublishIcon />, label: 'Ready to publish', value: (o.toPublish || []).length,
              note: 'approved, not live', onClick: () => setQueue('publish'), active: queue === 'publish' },
            { key: 'drafts', icon: <DraftIcon />, label: 'Drafts', value: (o.drafts || []).length,
              note: 'incl. returned', onClick: () => setQueue('drafts'), active: queue === 'drafts' },
            { key: 'overdue', icon: <OverdueIcon />, label: 'Review overdue', value: o.reviewOverdueCount, tone: UI.critical,
              note: o.reviewOverdueCount ? 'past review date' : 'all on time' },
            { key: 'soon', icon: <PeriodicIcon />, label: `Review in ${o.warningDays} days`, value: o.reviewDueSoonCount,
              tone: UI.warning, note: 'coming up' },
            { key: 'expiry', icon: <ExpiryIcon />, label: 'Expiring', value: (o.expiring || []).length,
              note: `within ${o.warningDays} days` },
          ].filter(Boolean)}
        />
      </Box>

      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid item xs={12} lg={7}>
          <Panel bodySx={{ px: 0, pb: 0 }}
                 title={<Box sx={{ px: 2.5 }}>
                   <Segmented size="sm" value={current.value} onChange={setQueue} ariaLabel="Work queue"
                              options={queues.map((q) => ({ value: q.value, label: q.label, count: q.list.length,
                                                            tone: q.tone }))} />
                 </Box>}>
            {current.list.length === 0 ? (
              <EmptyState icon={<DoneIcon />} title="Nothing here"
                          text={current.value === 'review' ? 'No documents are waiting for your approval.'
                            : current.value === 'publish' ? 'No approved documents are waiting to become effective.'
                            : 'No drafts or returned documents.'} />
            ) : current.list.map((d) => (
              <DocRow key={d.id} d={d} onOpen={onOpen}
                      accent={d.status === 'REJECTED' ? UI.critical : undefined}
                      right={current.value === 'drafts'
                        ? (d.status === 'REJECTED'
                          ? <Tooltip title={d.rejectionReason || ''}><span><StatusChip status="REJECTED" /></span></Tooltip>
                          : <Waiting days={d.waitingDays} verb="since created" />)
                        : current.value === 'scheduled'
                          ? <Typography variant="body2" noWrap>Effective {fmt(d.effectiveDate)}</Typography>
                        : current.value === 'review' && d.stepDaysLeft != null
                          ? (
                            <Typography variant="body2" noWrap sx={{ color: d.stepDaysLeft < 0 ? UI.critical : 'text.primary', fontWeight: d.stepDaysLeft < 0 ? 700 : 500 }}>
                              {d.step === 'REVIEW' ? 'Review' : 'Approval'} {d.stepDaysLeft < 0 ? `${-d.stepDaysLeft} day${d.stepDaysLeft === -1 ? '' : 's'} late`
                                : d.stepDaysLeft === 0 ? 'due today' : `due in ${d.stepDaysLeft} day${d.stepDaysLeft === 1 ? '' : 's'}`}
                            </Typography>
                          )
                          : <Waiting days={d.waitingDays} verb={current.value === 'review' ? 'in review' : 'since approval'} />} />
            ))}
            <Box sx={{ px: 2.5, py: 1.25, borderTop: '1px solid #F1F3F7' }}>
              <Button size="small" onClick={onShowAll}>See all documents</Button>
            </Box>
          </Panel>
        </Grid>
        <Grid item xs={12} lg={5}>
          <Panel bodySx={{ px: 0, pb: 0 }}
                 title={<Typography variant="h6" sx={{ px: 2.5, lineHeight: 1.2 }}>Periodic reviews</Typography>}
                 subtitle={<Box sx={{ px: 2.5 }}>Effective documents due for review in the next 90 days</Box>}>
            {reviewList.length === 0 ? (
              <EmptyState icon={<PeriodicIcon />} title="No reviews due" text="Nothing needs a periodic review in the next 90 days." />
            ) : reviewList.map((d) => (
              <DocRow key={d.id} d={d}
                      sub={<Typography variant="caption" color="text.secondary" component="div" noWrap>
                        <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: 'primary.main' }}>{d.docNumber}</Box>
                        {d.ownerName ? ` · ${d.ownerName}` : ''}
                      </Typography>}
                      onOpen={onOpen} accent={d.reviewDaysLeft < 0 ? UI.critical : undefined}
                      right={<ReviewCell date={d.reviewDate} daysLeft={d.reviewDaysLeft} />} />
            ))}
          </Panel>
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={5}>
          <Panel title="Effective documents by type">
            <BarList rows={byCat} emptyText="No effective documents yet." />
          </Panel>
        </Grid>
        <Grid item xs={12} md={7}>
          <Panel title="How current are effective documents" subtitle="Time since each document was last issued or revised">
            <ColumnChart rows={ageRows} height={170} />
          </Panel>
        </Grid>
      </Grid>
    </>
  );
};

/** Documents this person was asked to read and confirm. */
export const ToRead = ({ list, onOpen }) => (list?.length ? (
  <Box sx={{ mb: 2.5 }}>
    <Panel bodySx={{ px: 0, pb: 0 }} title={<Typography variant="h6" sx={{ px: 2.5, lineHeight: 1.2 }}>Please read</Typography>}
           subtitle={<Box sx={{ px: 2.5 }}>Open each document, read it and confirm</Box>}>
      {list.map((d) => (
        <DocRow key={d.id} d={d} onOpen={onOpen} accent={d.readDaysLeft < 0 ? UI.critical : undefined}
                right={<Typography variant="body2" noWrap sx={{ color: d.readDaysLeft < 0 ? UI.critical : 'text.primary', fontWeight: d.readDaysLeft < 0 ? 700 : 500 }}>
                  {d.readDaysLeft < 0 ? `${-d.readDaysLeft} day${d.readDaysLeft === -1 ? '' : 's'} late` : d.readDaysLeft === 0 ? 'Due today' : `Due ${fmt(d.readDueOn)}`}
                </Typography>} />
      ))}
    </Panel>
  </Box>
) : null);

/* ── My documents ────────────────────────────────────────────────────── */

export const MyDocuments = ({ o, onOpen }) => {
  const list = o.myDocuments || [];
  if (!list.length) {
    return <Panel><EmptyState icon={<DocIcon />} title="You don't own any documents"
                              text="Documents where you are the owner or author appear here with their next review date." /></Panel>;
  }
  return (
    <Panel bodySx={{ px: 0, pb: 0 }}
           title={<Typography variant="h6" sx={{ px: 2.5, lineHeight: 1.2 }}>Documents you own</Typography>}
           subtitle={<Box sx={{ px: 2.5 }}>
             {o.myReviewDueCount
               ? `${o.myReviewDueCount} due for periodic review within ${o.warningDays} days — open one to record the review, or start a new version.`
               : 'Work in progress first, then by next periodic review.'}
           </Box>}>
      {list.map((d) => (
        <DocRow key={d.id} d={d} onOpen={onOpen}
                accent={d.status === 'EFFECTIVE' && d.reviewDaysLeft < 0 ? UI.critical : undefined}
                right={d.status === 'EFFECTIVE'
                  ? <ReviewCell date={d.reviewDate} daysLeft={d.reviewDaysLeft} />
                  : <StatusChip status={d.scheduled ? 'SCHEDULED' : d.status} />} />
      ))}
    </Panel>
  );
};

/* ── Library ─────────────────────────────────────────────────────────── */

/** Category filter chips with counts, above the library table. */
export const CategoryChips = ({ counts, value, onChange, total }) => (
  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
    {[{ k: '', label: 'All', n: total },
      ...Object.entries(counts || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, label: categoryLabel(k), n }))]
      .map(({ k, label, n }) => {
        const sel = value === k;
        return (
          <Chip key={k || 'all'} clickable onClick={() => onChange(k)}
                label={<span>{label} <Box component="span" sx={{ opacity: 0.7, ml: 0.25 }}>{n}</Box></span>}
                sx={{ fontWeight: 600, borderRadius: 2,
                      bgcolor: sel ? '#E8F0FE' : '#F3F5F9', color: sel ? '#1565C0' : 'text.secondary',
                      border: '1px solid', borderColor: sel ? '#BFD5FB' : 'transparent' }} />
        );
      })}
  </Box>
);

/** "New and revised" strip: documents that recently became effective. */
export const RecentlyEffective = ({ list, onOpen, onDownload }) => {
  if (!list?.length) return null;
  return (
    <Box sx={{ mb: 2.5 }}>
      <Typography variant="overline" sx={{ fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary' }}>
        New and revised
      </Typography>
      <Box sx={{ display: 'grid', gap: 1.5, mt: 0.5,
                 gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(3, minmax(0,1fr))' } }}>
        {list.slice(0, 3).map((d) => (
          <Box key={d.id} sx={{ p: 1.75, borderRadius: '12px', border: '1px solid #EEF0F4', bgcolor: 'background.paper',
                                display: 'flex', gap: 1.5, alignItems: 'flex-start',
                                boxShadow: '0 1px 2px rgba(16,24,40,0.04)' }}>
            <DocIcon sx={{ color: '#257de0', mt: 0.25 }} />
            <ButtonBase onClick={() => onOpen(d.id)} sx={{ flex: 1, minWidth: 0, textAlign: 'left', display: 'block' }}>
              <Typography variant="body2" fontWeight={700} noWrap title={d.title}>{d.title}</Typography>
              <Typography variant="caption" color="text.secondary" component="div" noWrap>
                <Box component="span" sx={{ fontFamily: 'monospace' }}>{d.docNumber}</Box> · v{d.version}
              </Typography>
              <Typography variant="caption" sx={{ color: UI.good, fontWeight: 600 }}>Effective {fmt(d.effectiveDate)}</Typography>
            </ButtonBase>
            {onDownload && !d.downloadOff && (
              <Tooltip title="Download">
                <IconButton size="small" onClick={() => onDownload(d)} aria-label={`Download ${d.title}`}><DownloadIcon fontSize="small" /></IconButton>
              </Tooltip>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export { fmt as fmtDocDate };
