import React from 'react';
import { Box, Paper, Stack, Typography, Button } from '@mui/material';
import { useTheme } from '@mui/material/styles';

/**
 * The workflow as a flow chart. The main route runs down the middle, side
 * steps sit to the right, and send-backs of the selected step (or all of
 * them) loop round the left.
 */
export const STEP_NAMES = {
  DRAFT: 'Draft', PENDING_REVIEW: 'Peer review', PENDING_HOD: 'HOD assessment',
  PENDING_QA_REVIEW: 'QA evaluation', PENDING_INVESTIGATION: 'QA investigation',
  PENDING_DEPT_COMMENT: 'Department comments', PENDING_RA_REVIEW: 'RA evaluation',
  PENDING_CUSTOMER_COMMENT: 'Customer comment', PENDING_SITE_HEAD: 'Site Head',
  PENDING_HEAD_QA: 'Head QA approval', PENDING_ATTACHMENTS: 'Department attachments',
  PENDING_VERIFICATION: 'Verification', PENDING_VERIFICATION_REVIEW: 'Verification review',
  PENDING_CLOSURE: 'Closure by initiator', PENDING_CLOSURE_HOD: 'HOD closure', PENDING_FINAL_CLOSURE: 'Final closure',
  CLOSED: 'Closed', EFFECTIVENESS_PENDING: 'Effectiveness check', EFFECTIVENESS_REVIEW: 'Effectiveness review',
  EFFECTIVENESS_VERIFIED: 'Effectiveness verified', EFFECTIVENESS_FAILED: 'Not effective', DEVIATION_SPAWNED: 'Deviation raised',
  REJECTED: 'Rejected', REOPENED: 'Reopened', CANCELLED: 'Cancelled',
};
export const stepName = (s) => STEP_NAMES[s] || s;

/** Not drawn as steps of the route: a record can end up here from almost anywhere. */
const OUTCOMES = ['REJECTED', 'REOPENED', 'CANCELLED', 'DEVIATION_SPAWNED'];

const W = 210; const H = 58; const GAP = 46; const LEFT = 130; const RIGHT_X = LEFT + W + 110;

const layout = (stages) => {
  const by = Object.fromEntries(stages.map((s) => [s.status, s]));
  const onward = (s) => (by[s]?.moves || []).filter((m) => (m.kind === 'FORWARD' || m.kind === 'OPTION')
    && !OUTCOMES.includes(m.toStatus) && by[m.toStatus]);

  const main = [];
  let at = 'DRAFT';
  while (at && by[at] && !main.includes(at)) {
    main.push(at);
    const next = onward(at);
    // After closure there is no "forward": follow the only way on.
    at = (next.find((m) => m.kind === 'FORWARD') || (at === 'CLOSED' || at.startsWith('EFFECTIVENESS') ? next[0] : null))?.toStatus;
  }

  // Side steps, placed after the step that leads to them.
  const side = [];
  const seen = new Set(main);
  const visit = (s, row) => onward(s).forEach((m) => {
    if (seen.has(m.toStatus)) return;
    seen.add(m.toStatus);
    side.push({ status: m.toStatus, row: row + 0.5 });
    visit(m.toStatus, row + 1);
  });
  main.forEach((s, i) => visit(s, i));
  side.sort((a, b) => a.row - b.row);
  side.forEach((s, i) => { if (i > 0 && s.row < side[i - 1].row + 1) s.row = side[i - 1].row + 1; });

  const pos = {};
  main.forEach((s, i) => { pos[s] = { x: LEFT, y: i * (H + GAP), row: i }; });
  side.forEach((s) => { pos[s.status] = { x: RIGHT_X, y: s.row * (H + GAP), row: s.row, side: true }; });
  const rows = Math.max(main.length, ...side.map((s) => s.row + 1));
  return { by, main, pos, height: rows * (H + GAP) - GAP + 4, onward,
    unused: stages.map((s) => s.status).filter((s) => !pos[s] && !OUTCOMES.includes(s)),
    outcomes: OUTCOMES.filter((s) => by[s]) };
};

/** Line from one box to another; `lane` keeps parallel lines apart. */
const path = (a, b, kind, lane) => {
  if (kind === 'BACK') {
    const x = LEFT - 24 - lane * 14;
    const y1 = a.y + H / 2 - 8; const y2 = b.y + H / 2 + 8;
    return `M${a.x},${y1} H${x + 8} Q${x},${y1} ${x},${y1 - 8} V${y2 + 8} Q${x},${y2} ${x + 8},${y2} H${b.x - 2}`;
  }
  if (!a.side && !b.side) {
    if (b.row === a.row + 1) return `M${a.x + W / 2},${a.y + H} V${b.y - 2}`;
    const x = LEFT + W + 22 + lane * 14;                       // skips a step: pass it on the right
    const y1 = a.y + H / 2 + 14; const y2 = b.y + H / 2 - 14;
    return `M${a.x + W},${y1} H${x} V${y2} H${b.x + W + 2}`;
  }
  if (a.side && b.side) return `M${a.x + W / 2},${a.y + H} V${b.y - 2}`;
  if (b.side) return `M${a.x + W},${a.y + H / 2} H${b.x + 40} V${b.y - 2}`;
  const x = a.x + W - 40;                                      // a side step rejoining the main route
  if (b.y < a.y) return `M${x},${a.y} V${b.y + H / 2 - 14} H${b.x + W + 2}`;
  return `M${x},${a.y + H} V${b.y + H / 2} H${b.x + W + 2}`;
};

const WorkflowFlowChart = ({ stages, selected, onSelect, showBacks, who, changed }) => {
  const theme = useTheme();
  const { by, main, pos, height, onward, unused, outcomes } = layout(stages);
  const colors = { FORWARD: theme.palette.success.main, OPTION: theme.palette.info.main, BACK: theme.palette.warning.main };

  const edges = [];
  let backLane = 0; let skipLane = 0;
  Object.keys(pos).forEach((from) => {
    onward(from).forEach((m) => {
      if (!pos[m.toStatus]) return;
      const skips = !pos[from].side && !pos[m.toStatus].side && pos[m.toStatus].row !== pos[from].row + 1;
      edges.push({ from, to: m.toStatus, kind: m.kind, lane: skips ? skipLane++ % 4 : 0 }); // eslint-disable-line no-plusplus
    });
    if (showBacks || from === selected) {
      by[from].moves.filter((m) => m.kind === 'BACK' && pos[m.toStatus]).forEach((m) => {
        edges.push({ from, to: m.toStatus, kind: 'BACK', lane: backLane++ % 7 }); // eslint-disable-line no-plusplus
      });
    }
  });

  const small = (list, title) => list.length > 0 && (
    <Box sx={{ mt: 3 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>{title}</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {list.map((s) => (
          <Button key={s} size="small" color="inherit" variant={s === selected ? 'contained' : 'outlined'}
                  aria-pressed={s === selected} onClick={() => onSelect(s)}>{stepName(s)}</Button>
        ))}
      </Stack>
    </Box>
  );

  return (
    <Paper variant="outlined" sx={{ p: 3, overflowX: 'auto' }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 0.5, mb: 3 }}>
        {[['FORWARD', 'Main route'], ['OPTION', 'Other way on'], ['BACK', 'Send back']].map(([k, text]) => (
          <Stack key={k} direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 24, borderTop: `2px ${k === 'FORWARD' ? 'solid' : 'dashed'} ${colors[k]}` }} />
            <Typography variant="caption">{text}</Typography>
          </Stack>
        ))}
      </Stack>
      <Box sx={{ position: 'relative', width: RIGHT_X + W + 4, height }}>
        <svg width={RIGHT_X + W + 4} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden="true">
          <defs>
            {Object.keys(colors).map((k) => (
              <marker key={k} id={`wf-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={colors[k]} />
              </marker>
            ))}
          </defs>
          {edges.map((e) => (
            <path key={`${e.from}-${e.to}`} d={path(pos[e.from], pos[e.to], e.kind, e.lane)} fill="none"
                  stroke={colors[e.kind]} strokeWidth={e.from === selected ? 3 : 1.75}
                  strokeDasharray={e.kind === 'FORWARD' ? undefined : '6 4'}
                  opacity={selected && e.from !== selected && e.kind !== 'FORWARD' ? 0.45 : 1}
                  markerEnd={`url(#wf-${e.kind})`} />
          ))}
        </svg>
        {Object.entries(pos).map(([s, p]) => {
          const on = s === selected;
          const end = s === 'CLOSED' || s === 'EFFECTIVENESS_VERIFIED' || s === 'EFFECTIVENESS_FAILED';
          return (
            <Box key={s} component="button" type="button" aria-pressed={on} onClick={() => onSelect(s)}
              sx={{
                position: 'absolute', left: p.x, top: p.y, width: W, height: H, px: 1.5,
                font: 'inherit', textAlign: 'center', cursor: 'pointer', color: 'text.primary',
                bgcolor: on ? 'primary.main' : 'background.paper',
                ...(on && { color: 'primary.contrastText' }),
                border: `2px ${p.side ? 'dashed' : 'solid'}`,
                borderColor: on ? 'primary.main' : end ? 'success.main' : p.side ? 'info.main' : 'divider',
                borderRadius: s === 'DRAFT' || end ? 8 : 1.5,
                '&:hover': { borderColor: 'primary.main' },
                '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.light', outlineOffset: 2 },
              }}>
              <Typography variant="body2" fontWeight={700} component="span" sx={{ display: 'block', lineHeight: 1.3 }}>
                {main.includes(s) ? `${main.indexOf(s) + 1}. ` : ''}{stepName(s)}{changed?.has(s) ? ' •' : ''}
              </Typography>
              <Typography variant="caption" component="span" sx={{ display: 'block', opacity: 0.8, lineHeight: 1.3 }} noWrap>
                {who(s)}
              </Typography>
            </Box>
          );
        })}
      </Box>
      {small(outcomes, 'Other outcomes')}
      {small(unused, 'Steps this workflow does not use')}
    </Paper>
  );
};

export default WorkflowFlowChart;
