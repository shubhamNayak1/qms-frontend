import React, { useState } from 'react';
import { Box, Typography } from '@mui/material';
import { UI } from '../../../components/ui';
import { formatDateTime } from '../../../utils/helpers';

const W = 640, H = 190, L = 52, R = 70, T = 12, B = 22;

/** Results of one test over time with its limits. Results out of trend are marked. */
const TrendChart = ({ results = [], rule }) => {
  const [hover, setHover] = useState(null);
  if (results.length < 2) return <Typography variant="body2" color="text.secondary">The chart appears after two results.</Typography>;
  const limits = [['Upper', rule.ucl, UI.critical], ['Target', rule.targetValue, '#64748B'], ['Lower', rule.lcl, UI.critical]].filter(([, v]) => v != null);
  const all = [...results.map((r) => Number(r.value)), ...limits.map(([, v]) => Number(v))];
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || Math.abs(hi) || 1) * 0.1;
  const y = (v) => T + (H - T - B) * (1 - (v - lo + pad) / (hi - lo + 2 * pad));
  const x = (i) => L + ((W - L - R) * i) / (results.length - 1);
  const show = (v) => Number(Number(v).toPrecision(5));
  const h = hover == null ? null : results[hover];
  return (
    <Box>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Results of ${rule.testName}`} onMouseLeave={() => setHover(null)}>
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke={UI.hairline} />
        {[lo, hi].map((v) => <text key={v} x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="#64748B">{show(v)}</text>)}
        {limits.map(([name, v, color]) => (
          <g key={name}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={color} strokeWidth="1" strokeDasharray="5 4" />
            <text x={W - R + 6} y={y(v) + 4} fontSize="11" fill="#475569">{name} {show(v)}</text>
          </g>
        ))}
        <polyline fill="none" stroke={UI.series1} strokeWidth="2" points={results.map((r, i) => `${x(i)},${y(r.value)}`).join(' ')} />
        {results.map((r, i) => (
          <g key={r.id} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - (W - L - R) / results.length / 2} y={T} width={(W - L - R) / results.length} height={H - T - B} fill="transparent" />
            {r.signalId
              ? <path d={`M${x(i)} ${y(r.value) - 7} l7 12 h-14 z`} fill={UI.critical} stroke="#fff" strokeWidth="1.5" />
              : <circle cx={x(i)} cy={y(r.value)} r={hover === i ? 5 : 4} fill={UI.series1} stroke="#fff" strokeWidth="1.5" />}
          </g>
        ))}
      </svg>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ minHeight: 20 }}>
        {h ? `${formatDateTime(h.observedAt)} · ${h.value}${h.batchNumber ? ` · batch ${h.batchNumber}` : ''}${h.signalId ? ' · out of trend' : ''}` : 'Triangle: out of trend. Point at a result for details.'}
      </Typography>
    </Box>
  );
};

export default TrendChart;
