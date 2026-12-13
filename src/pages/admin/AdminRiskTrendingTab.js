import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Stack, Typography, IconButton, Tooltip, Alert, Chip,
  Table, TableHead, TableRow, TableCell, TableBody,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Timeline as TrendIcon,
} from '@mui/icons-material';
import { getRiskTrendingApi } from '../../api/managementReviewApi';

/**
 * Phase 4 Stage 10C / 10G — longitudinal risk trending.
 *
 * Backend MV bi_risk_trending returns one row per (month, risk_level)
 * for open risks. This page draws:
 *   - a dependency-free SVG stacked-area chart of counts over time,
 *   - a per-month table with avg_rpn + max_rpn (useful for inspections).
 *
 * Deliberately no chart library — the dataset is a handful of months,
 * four risk levels, and a small SVG keeps the frontend bundle lean.
 */

const LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const COLOR = {
  CRITICAL: '#b71c1c',
  HIGH:     '#ef6c00',
  MEDIUM:   '#f9a825',
  LOW:      '#2e7d32',
};

const formatMonth = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
};

const AdminRiskTrendingTab = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await getRiskTrendingApi();
      // Each row: [month, risk_level, n, avg_rpn, max_rpn]
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load risk trend.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Pivot into month -> level -> stats
  const months = useMemo(() => {
    const byMonth = new Map();
    for (const r of rows) {
      const monthStr = typeof r[0] === 'string' ? r[0] : new Date(r[0]).toISOString().slice(0, 10);
      if (!byMonth.has(monthStr)) byMonth.set(monthStr, {});
      byMonth.get(monthStr)[r[1]] = { n: Number(r[2] || 0), avg: Number(r[3] || 0), max: Number(r[4] || 0) };
    }
    return [...byMonth.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, cells]) => ({ month, cells }));
  }, [rows]);

  const maxTotal = useMemo(() =>
    Math.max(1, ...months.map(m =>
      LEVELS.reduce((sum, lvl) => sum + (m.cells[lvl]?.n || 0), 0),
    )),
    [months],
  );

  const svgSize = { w: 640, h: 220, pad: 32 };

  // Stacked-area polygons — top to bottom: CRITICAL on top (most severe).
  // Build cumulative counts per month from LOW upward so the polygon
  // bands stack in the usual order.
  const bands = useMemo(() => {
    if (months.length === 0) return [];
    const stride = (svgSize.w - 2 * svgSize.pad) / Math.max(1, months.length - 1);
    const scaleY = (v) => svgSize.h - svgSize.pad - (v / maxTotal) * (svgSize.h - 2 * svgSize.pad);

    const cum = months.map(() => 0);
    const out = [];
    for (const level of ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) {
      const lowerY = cum.map(scaleY);
      const upperY = months.map((m, i) => {
        cum[i] += m.cells[level]?.n || 0;
        return scaleY(cum[i]);
      });
      const xs = months.map((_, i) => svgSize.pad + i * stride);
      const topPoints = xs.map((x, i) => `${x},${upperY[i]}`).join(' ');
      const bottomPoints = xs.map((x, i) => `${x},${lowerY[i]}`).reverse().join(' ');
      out.push({ level, points: `${topPoints} ${bottomPoints}` });
    }
    return out;
  }, [months, maxTotal, svgSize.pad, svgSize.h, svgSize.w]);

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <TrendIcon color="primary" />
        <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
          Risk register — longitudinal trend
        </Typography>
        <Tooltip title="Refresh">
          <IconButton onClick={refresh} size="small" disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        Posture snapshot of the <b>open</b> risk register, grouped by month
        and level. The goal to track over time is a shrinking share of the
        HIGH/CRITICAL area. Refreshed by the BI runner every 15 minutes.
      </Alert>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        {months.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {loading ? 'Loading…' : 'No open risks in the register yet.'}
          </Typography>
        ) : (
          <>
            <svg width="100%" viewBox={`0 0 ${svgSize.w} ${svgSize.h}`} style={{ maxWidth: svgSize.w }}>
              {/* axes */}
              <line x1={svgSize.pad} y1={svgSize.h - svgSize.pad} x2={svgSize.w - svgSize.pad} y2={svgSize.h - svgSize.pad} stroke="#aaa" />
              <line x1={svgSize.pad} y1={svgSize.pad} x2={svgSize.pad} y2={svgSize.h - svgSize.pad} stroke="#aaa" />
              {bands.map(b => (
                <polygon key={b.level} points={b.points} fill={COLOR[b.level]} fillOpacity="0.75" stroke={COLOR[b.level]} />
              ))}
              {months.map((m, i) => {
                const stride = (svgSize.w - 2 * svgSize.pad) / Math.max(1, months.length - 1);
                const x = svgSize.pad + i * stride;
                return (
                  <text key={m.month} x={x} y={svgSize.h - svgSize.pad + 14} textAnchor="middle" fontSize="10" fill="#555">
                    {formatMonth(m.month)}
                  </text>
                );
              })}
              <text x={svgSize.pad - 4} y={svgSize.pad - 6} textAnchor="end" fontSize="10" fill="#555">{maxTotal}</text>
              <text x={svgSize.pad - 4} y={svgSize.h - svgSize.pad} textAnchor="end" fontSize="10" fill="#555">0</text>
            </svg>
            <Stack direction="row" spacing={2} sx={{ mt: 1 }}>
              {LEVELS.map(lvl => (
                <Stack key={lvl} direction="row" alignItems="center" spacing={0.5}>
                  <Box sx={{ width: 12, height: 12, bgcolor: COLOR[lvl], borderRadius: 0.5 }} />
                  <Typography variant="caption">{lvl}</Typography>
                </Stack>
              ))}
            </Stack>
          </>
        )}
      </Paper>

      <Paper variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Month</TableCell>
              {LEVELS.map(l => <TableCell key={l} align="right">{l}</TableCell>)}
              <TableCell align="right">Total</TableCell>
              <TableCell align="right">Max RPN</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={7} align="center">Loading…</TableCell></TableRow>
            )}
            {!loading && months.length === 0 && (
              <TableRow><TableCell colSpan={7} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                No open risks yet.
              </TableCell></TableRow>
            )}
            {months.map(m => {
              const total = LEVELS.reduce((s, l) => s + (m.cells[l]?.n || 0), 0);
              const maxRpn = Math.max(0, ...LEVELS.map(l => m.cells[l]?.max || 0));
              return (
                <TableRow key={m.month} hover>
                  <TableCell>{formatMonth(m.month)}</TableCell>
                  {LEVELS.map(l => (
                    <TableCell key={l} align="right">
                      {m.cells[l]?.n ? (
                        <Chip
                          size="small"
                          label={m.cells[l].n}
                          sx={{ bgcolor: COLOR[l], color: 'white' }}
                        />
                      ) : '—'}
                    </TableCell>
                  ))}
                  <TableCell align="right"><b>{total}</b></TableCell>
                  <TableCell align="right">{maxRpn || '—'}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
};

export default AdminRiskTrendingTab;
