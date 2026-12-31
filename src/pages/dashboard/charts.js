import React, { useMemo, useState } from 'react';
import { Box, Typography, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';

/*
 * Lightweight SVG charts for the dashboard (no chart library).
 *
 * Colours follow the dataviz reference palette: categorical slot 1 (blue)
 * and slot 2 (orange) for two-series comparisons, one blue hue for
 * single-series magnitude, an ordinal blue ramp for ordered buckets, and the
 * reserved "critical" red only for overdue — always next to a text label.
 * Text always uses the theme's text colours, never the series colour.
 */
export const VIZ = {
  series1: '#257de0',   // blue
  series2: '#f47230',   // orange
  critical: '#dc3c3d',
  ramp: ['#84b9f3', '#519ced', '#2370cd', '#0f4a96'],  // ordinal, light → dark
  grid: '#e5e7eb',
  axis: '#6b7280',
};

const fmtWeek = (iso) => {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

const niceMax = (v) => {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 2 ? 2 : n <= 5 ? 5 : 10;
  const m = step * pow;
  return m % 2 ? m + 1 : m;          // keep the mid tick a whole number
};

export const Legend = ({ items }) => (
  <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 1 }}>
    {items.map((it) => (
      <Box key={it.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Box sx={{ width: 12, height: it.line ? 3 : 12, borderRadius: it.line ? 2 : '3px', bgcolor: it.color }} />
        <Typography variant="caption" color="text.secondary">{it.label}</Typography>
      </Box>
    ))}
  </Box>
);

/** Raised vs closed per week: two 2px lines, crosshair + tooltip on hover. */
export const TrendChart = ({ data = [], height = 220, showTable = false }) => {
  const [hover, setHover] = useState(null);
  const W = 640, H = height, pad = { l: 34, r: 74, t: 12, b: 26 };
  const max = niceMax(Math.max(1, ...data.map((d) => Math.max(d.raised, d.closed))));
  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(data.length - 1, 1);
  const y = (v) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  // Smooth curve: cubic segments with horizontal-midpoint control points,
  // which never overshoot the data vertically.
  const path = (key) => data.map((d, i) => {
    if (!i) return `M${x(0)},${y(d[key])}`;
    const xm = (x(i - 1) + x(i)) / 2;
    return `C${xm},${y(data[i - 1][key])} ${xm},${y(d[key])} ${x(i)},${y(d[key])}`;
  }).join(' ');
  const area = (key) => `${path(key)} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const ticks = [0, max / 2, max];

  if (showTable) {
    return (
      <Table size="small" aria-label="Records raised and closed per week">
        <TableHead><TableRow><TableCell>Week of</TableCell><TableCell align="right">Raised</TableCell><TableCell align="right">Closed</TableCell></TableRow></TableHead>
        <TableBody>
          {data.map((d) => (
            <TableRow key={d.weekStart}><TableCell>{fmtWeek(d.weekStart)}</TableCell><TableCell align="right">{d.raised}</TableCell><TableCell align="right">{d.closed}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <Box sx={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
           aria-label="Line chart of records raised and closed per week over the last 12 weeks"
           onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={VIZ.grid} strokeWidth="1" strokeDasharray={t ? '4 4' : undefined} />
            <text x={pad.l - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill={VIZ.axis}>{t}</text>
          </g>
        ))}
        {data.map((d, i) => (data.length - 1 - i) % 2 === 0 && (
          <text key={d.weekStart} x={x(i)} y={H - 6} fontSize="11" fill={VIZ.axis}
                textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}>{fmtWeek(d.weekStart)}</text>
        ))}
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke={VIZ.axis} strokeDasharray="3 3" />
        )}
        <defs>
          <linearGradient id="viz-raised-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={VIZ.series1} stopOpacity="0.22" />
            <stop offset="100%" stopColor={VIZ.series1} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="viz-closed-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={VIZ.series2} stopOpacity="0.16" />
            <stop offset="100%" stopColor={VIZ.series2} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area('raised')} fill="url(#viz-raised-fill)" />
        <path d={area('closed')} fill="url(#viz-closed-fill)" />
        <path d={path('raised')} fill="none" stroke={VIZ.series1} strokeWidth="2.5" strokeLinecap="round" />
        <path d={path('closed')} fill="none" stroke={VIZ.series2} strokeWidth="2.5" strokeLinecap="round" />
        {hover != null && ['raised', 'closed'].map((k) => (
          <circle key={k} cx={x(hover)} cy={y(data[hover][k])} r="4.5"
                  fill={k === 'raised' ? VIZ.series1 : VIZ.series2} stroke="#fff" strokeWidth="2" />
        ))}
        {/* direct end labels in the right margin, nudged apart if close */}
        {data.length > 0 && (() => {
          const last = data[data.length - 1];
          let yr = y(last.raised), yc = y(last.closed);
          if (Math.abs(yr - yc) < 14) { const m = (yr + yc) / 2; const up = last.raised >= last.closed; yr = m + (up ? -8 : 8); yc = m + (up ? 8 : -8); }
          return (
            <>
              <text x={x(data.length - 1) + 8} y={yr + 4} fontSize="11" fill="#374151" fontWeight="600">Raised {last.raised}</text>
              <text x={x(data.length - 1) + 8} y={yc + 4} fontSize="11" fill="#374151" fontWeight="600">Closed {last.closed}</text>
            </>
          );
        })()}
        {/* hit areas wider than the marks */}
        {data.map((d, i) => (
          <rect key={d.weekStart} x={x(i) - (W - pad.l - pad.r) / data.length / 2} y={pad.t}
                width={(W - pad.l - pad.r) / data.length} height={H - pad.t - pad.b}
                fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hover != null && (
        <Box sx={{
          position: 'absolute', top: 4, left: `${(x(hover) / W) * 100}%`,
          transform: x(hover) > W * 0.7 ? 'translateX(-105%)' : 'translateX(8px)',
          bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider',
          borderRadius: 1.5, boxShadow: 2, px: 1.25, py: 0.75, pointerEvents: 'none', minWidth: 130,
        }}>
          <Typography variant="caption" fontWeight={700} display="block">Week of {fmtWeek(data[hover].weekStart)}</Typography>
          {[['Raised', 'raised', VIZ.series1], ['Closed', 'closed', VIZ.series2]].map(([l, k, c]) => (
            <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: c }} />
              <Typography variant="caption" sx={{ flex: 1 }}>{l}</Typography>
              <Typography variant="caption" fontWeight={700}>{data[hover][k]}</Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
};

/**
 * Horizontal bars with the label above each bar and the value at its end.
 * One series → one hue. `accent` (count, label) marks a sub-count such as
 * overdue in the reserved critical red, with its own text label.
 */
export const BarList = ({ rows = [], color = VIZ.series1, onClick, emptyText = 'Nothing to show yet.', max: fixedMax, suffix = '' }) => {
  const max = fixedMax || Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>{emptyText}</Typography>;
  return (
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {rows.map((r) => (
        <Box component="li" key={r.label}
             onClick={onClick ? () => onClick(r) : undefined}
             title={`${r.label}: ${r.value}${r.accent ? ` (${r.accent} ${r.accentLabel || ''})` : ''}`}
             sx={{ mb: 1.1, cursor: onClick ? 'pointer' : 'default', borderRadius: 1,
                   '&:hover .bar': { filter: 'brightness(0.9)' } }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
            <Typography variant="caption" color="text.primary" noWrap sx={{ pr: 1 }}>{r.label}</Typography>
            <Typography variant="caption" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>
              {r.value}{suffix}
              {r.note && <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500, ml: 0.75 }}>{r.note}</Box>}
              {r.accent > 0 && (
                <Box component="span" sx={{ color: 'error.dark', fontWeight: 600, ml: 0.75 }}>
                  · {r.accent} {r.accentLabel || ''}
                </Box>
              )}
            </Typography>
          </Box>
          <Box sx={{ height: 10, bgcolor: '#F1F3F7', borderRadius: '5px', overflow: 'hidden', display: 'flex' }}>
            {r.accent > 0 && (
              <Box className="bar" sx={{ width: `${(r.accent / max) * 100}%`, bgcolor: VIZ.critical,
                                         borderRadius: '4px 0 0 4px', mr: '2px' }} />
            )}
            <Box className="bar" sx={{ width: `${((r.value - (r.accent || 0)) / max) * 100}%`,
                                       bgcolor: r.color || color, borderRadius: r.accent > 0 ? '0 4px 4px 0' : '4px' }} />
          </Box>
        </Box>
      ))}
    </Box>
  );
};

/** Vertical columns for ordered buckets (e.g. record age), ordinal ramp. */
export const ColumnChart = ({ rows = [], height = 150 }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.5, height, pt: 2 }}
         role="img" aria-label={rows.map((r) => `${r.label}: ${r.value}`).join(', ')}>
      {rows.map((r, i) => (
        <Box key={r.label} title={`${r.label}: ${r.value} record(s)`}
             sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
          <Typography variant="caption" fontWeight={700}>{r.value}</Typography>
          <Box sx={{ width: '70%', maxWidth: 46, height: `${Math.max((r.value / max) * 100, r.value ? 4 : 0)}%`,
                     bgcolor: r.color || VIZ.ramp[Math.min(i, VIZ.ramp.length - 1)],
                     borderRadius: '4px 4px 0 0', minHeight: r.value ? 4 : 0 }} />
          <Box sx={{ height: '1px', width: '100%', bgcolor: VIZ.grid }} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, fontSize: 11, textAlign: 'center' }}>{r.label}</Typography>
        </Box>
      ))}
      {total === 0 && <Typography variant="body2" color="text.secondary">No open records.</Typography>}
    </Box>
  );
};

/** One row per record type: columns for the records raised in each of the last weeks, on one common scale. */
export const SmallTrends = ({ rows = [], weeks = [] }) => {
  const max = Math.max(1, ...rows.flatMap((r) => r.values));
  return (
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {rows.map((r) => (
        <Box component="li" key={r.label} sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.5, mb: 1.5 }}>
          <Typography variant="caption" noWrap sx={{ width: 110, flexShrink: 0 }}>{r.label}</Typography>
          <Box role="img" aria-label={`${r.label}: ${r.values.join(', ')} raised per week`}
               sx={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '2px', height: 34, borderBottom: `1px solid ${VIZ.grid}` }}>
            {r.values.map((v, i) => (
              <Box key={weeks[i] || i} title={`Week of ${weeks[i] ? fmtWeek(weeks[i]) : i + 1}: ${v} raised`}
                   sx={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', '&:hover > span': { filter: 'brightness(0.85)' } }}>
                <Box component="span" sx={{ width: '100%', height: `${(v / max) * 100}%`, bgcolor: VIZ.series1, borderRadius: '3px 3px 0 0' }} />
              </Box>
            ))}
          </Box>
          <Typography variant="caption" fontWeight={700} sx={{ width: 28, textAlign: 'right' }}>
            {r.values.reduce((s, v) => s + v, 0)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

/** 1-week-per-point sparkline values from a weekly trend. */
export const useSpark = (trend, key) =>
  useMemo(() => (trend || []).map((w) => w[key]), [trend, key]);
