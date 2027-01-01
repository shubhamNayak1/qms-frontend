import React from 'react';
import { Box, Typography, Tooltip, Chip, useMediaQuery, useTheme } from '@mui/material';
import {
  Check as CheckIcon,
  HourglassTop as InProgressIcon,
  RadioButtonUnchecked as PendingIcon,
  Cancel as TerminalIcon,
} from '@mui/icons-material';
import { getWorkflowStages } from './qmsConstants';
import { liveStages } from './liveWorkflow';

/**
 * Visual pipeline showing where a record is in its workflow.
 *
 * - Past stages   render in green with a check.
 * - Current stage renders highlighted (primary colour) with an hourglass.
 * - Future stages render greyed out.
 * - Optional branch stages are shown but lighter / italic so the eye
 *   knows they don't always apply.
 *
 * If the record is in a terminal state outside the canonical happy-path
 * (REJECTED, CANCELLED, REOPENED) we render a separate banner instead of
 * trying to position it in the pipeline.
 *
 * Props:
 *   moduleKey : qms module key (capa, deviation, incident, marketComplaint, changeControl)
 *   status    : current QmsStatus
 */
const TERMINAL_BANNERS = {
  REJECTED:  { label: 'Rejected — sent back to initiator',  color: 'error',   icon: <TerminalIcon /> },
  CANCELLED: { label: 'Cancelled',                          color: 'default', icon: <TerminalIcon /> },
  REOPENED:  { label: 'Reopened — back at Draft',           color: 'warning', icon: <InProgressIcon /> },
};

// Statuses after closure (CAPA effectiveness checks) count as "closed".
const POST_CLOSURE = new Set(['EFFECTIVENESS_PENDING', 'EFFECTIVENESS_REVIEW', 'EFFECTIVENESS_VERIFIED', 'EFFECTIVENESS_FAILED']);

const WorkflowStageStepper = ({ moduleKey, status, record }) => {
  const stages = liveStages(getWorkflowStages(moduleKey), record);
  const theme  = useTheme();
  // Stage 15A (Batch-1 #2): 10 microscopic horizontal stages were unreadable
  // on narrow viewports. Below `lg` we flip to a left-rail vertical stepper
  // so each stage has room to breathe; horizontal stays on wide desktops.
  const vertical = useMediaQuery(theme.breakpoints.down('lg'));
  const phone    = useMediaQuery(theme.breakpoints.down('sm'));
  if (!stages.length) return null;

  // Special non-canonical states
  if (TERMINAL_BANNERS[status]) {
    const t = TERMINAL_BANNERS[status];
    return (
      <Box sx={{ mb: 2 }}>
        <Chip icon={t.icon} label={t.label} color={t.color} />
      </Box>
    );
  }

  const closedIndex  = stages.findIndex((s) => s.key === 'CLOSED');
  let currentIndex   = stages.findIndex((s) => s.key === status);
  if (currentIndex < 0 && POST_CLOSURE.has(status)) currentIndex = closedIndex + 1;
  const isDone = currentIndex > closedIndex || status === 'CLOSED';

  // Phones: a one-line progress summary instead of a tall list.
  if (phone) {
    const total = stages.length;
    const pos   = Math.min(Math.max(currentIndex, 0), total - 1);
    const label = isDone ? 'Closed' : (stages[pos]?.label || status);
    const pct   = isDone ? 100 : Math.round((pos / Math.max(total - 1, 1)) * 100);
    return (
      <Box sx={{ mb: 2 }} aria-label={`Workflow step ${pos + 1} of ${total}: ${label}`}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="body2" fontWeight={700}>{label}</Typography>
          <Typography variant="caption" color="text.secondary">Step {Math.min(pos + 1, total)} of {total}</Typography>
        </Box>
        <Box sx={{ height: 6, borderRadius: 3, bgcolor: 'grey.200', overflow: 'hidden' }}>
          <Box sx={{ width: `${pct}%`, height: '100%', bgcolor: isDone ? 'success.main' : 'primary.main' }} />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={vertical ? {
        display: 'flex', flexDirection: 'column', alignItems: 'stretch',
        gap: 0, mb: 2, pr: 1, borderLeft: '1px solid', borderColor: 'divider',
      } : {
        display: 'flex', alignItems: 'flex-start', overflowX: 'auto', pb: 1,
        gap: 0.5, mb: 2, borderBottom: '1px solid', borderColor: 'divider',
      }}>
      {stages.map((stage, i) => {
        // An optional stage is "skipped" when the record moved past it
        // without visiting it, or when its routing flag says it won't apply.
        const flaggedOff = stage.flag && record && record[stage.flag] === false;
        const visited = (record?.statusHistory || []).some((h) =>
                (h.toStatus || h.newStatus || h.status) === stage.key);
        const skipped = stage.optional && i < currentIndex && (flaggedOff || !visited);
        const past    = !skipped && (i < currentIndex || (isDone && stage.key === 'CLOSED'));
        const current = !skipped && !isDone && i === currentIndex;
        const future  = !skipped && !past && !current;

        const tone = skipped ? 'text.disabled'
                  : past    ? 'success.main'
                  : current ? 'primary.main'
                  : 'text.disabled';
        const bg   = past    ? 'success.50'
                  : current ? 'primary.50'
                  : 'transparent';

        const Icon = past    ? CheckIcon
                  : current ? InProgressIcon
                  : PendingIcon;

        if (vertical) {
          return (
            <Box key={stage.key} sx={{
                display: 'flex', alignItems: 'center', gap: 1.25, py: 0.6, pl: 1.25,
                bgcolor: bg, borderRadius: 1, opacity: skipped || (future && stage.optional) ? 0.55 : 1,
                textDecoration: skipped ? 'line-through' : 'none',
                position: 'relative',
                '&::before': i === 0 ? {} : {
                  content: '""', position: 'absolute', left: -1, top: -8, width: 2, height: 8,
                  bgcolor: past ? 'success.light' : 'divider',
                },
              }}>
              <Box sx={{
                  width: 26, height: 26, borderRadius: '50%',
                  bgcolor: past ? 'success.main' : current ? 'primary.main' : 'grey.300',
                  color: past || current ? 'white' : 'text.secondary',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                <Icon sx={{ fontSize: 16 }} />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2"
                            fontWeight={current ? 700 : 500}
                            sx={{ color: tone, lineHeight: 1.2,
                                  fontStyle: stage.optional ? 'italic' : 'normal' }}>
                  {stage.label}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.disabled', lineHeight: 1 }}>
                  {skipped ? 'Skipped' : `${stage.actor}${stage.optional ? ' · optional' : ''}`}
                </Typography>
              </Box>
            </Box>
          );
        }
        return (
          <React.Fragment key={stage.key}>
            <Tooltip title={`${stage.label} · ${stage.actor}${stage.optional ? ' (optional)' : ''}`}
                     arrow placement="top">
              <Box sx={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  minWidth: 88, py: 0.6, px: 0.4, borderRadius: 1.5,
                  bgcolor: bg, opacity: skipped || (future && stage.optional) ? 0.55 : 1,
                  flexShrink: 0,
                }}>
                <Box sx={{
                    width: 26, height: 26, borderRadius: '50%',
                    bgcolor: past ? 'success.main' : current ? 'primary.main' : 'grey.300',
                    color: past || current ? 'white' : 'text.secondary',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                  <Icon sx={{ fontSize: 16 }} />
                </Box>
                <Typography variant="caption"
                            fontWeight={current ? 700 : 500}
                            sx={{ mt: 0.4, color: tone, lineHeight: 1.1, textAlign: 'center',
                                  fontStyle: stage.optional ? 'italic' : 'normal' }}>
                  {stage.label}
                </Typography>
                <Typography variant="caption"
                            sx={{ fontSize: 9, color: 'text.disabled', lineHeight: 1 }}>
                  {skipped ? 'Skipped' : stage.actor}
                </Typography>
              </Box>
            </Tooltip>
            {i < stages.length - 1 && (
              <Box sx={{
                  alignSelf: 'center', flex: '0 0 14px', height: 2,
                  bgcolor: past ? 'success.light' : 'divider',
                  mt: '8px',
                }} />
            )}
          </React.Fragment>
        );
      })}
    </Box>
  );
};

export default WorkflowStageStepper;
