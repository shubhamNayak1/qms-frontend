import React from 'react';
import { UI } from '../../components/ui';

export const VECTORS = [['MAN', 'Man'], ['MACHINE', 'Machine'], ['MATERIAL', 'Material'], ['METHOD', 'Method'], ['ENVIRONMENT', 'Environment'], ['MEASUREMENT', 'Measurement']];

const W = 760, MID = 150, HEAD = 610, STEP = 190;
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Ishikawa diagram: three bones above, three below, the causes along them and the problem at the head. */
const FishboneDiagram = ({ causes, problem }) => {
  const most = Math.max(3, ...VECTORS.map(([k]) => (causes[k] || []).length));
  const reach = Math.max(110, most * 20 + 34);
  const mid = Math.max(MID, reach + 24);
  return (
    <svg viewBox={`0 0 ${W} ${mid * 2}`} width="100%" role="img" aria-label="Cause-and-effect diagram">
      <line x1={14} x2={HEAD} y1={mid} y2={mid} stroke={UI.series1} strokeWidth="3" />
      <rect x={HEAD} y={mid - 34} width={W - HEAD - 6} height={68} rx="6" fill={UI.series1} />
      <foreignObject x={HEAD + 6} y={mid - 30} width={W - HEAD - 18} height={60}>
        <div style={{ color: '#fff', fontSize: 12, fontWeight: 600, height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', overflow: 'hidden', lineHeight: 1.25 }}>{cut(problem || '', 70)}</div>
      </foreignObject>
      {VECTORS.map(([key, label], n) => {
        const up = n < 3 ? -1 : 1;
        const foot = 200 + (n % 3) * STEP, top = foot - 60, end = mid + up * reach;
        const xAt = (y) => foot + ((top - foot) * (y - mid)) / (end - mid);
        return (
          <g key={key}>
            <line x1={top} y1={end} x2={foot} y2={mid} stroke="#64748B" strokeWidth="1.5" />
            <text x={top} y={end + up * 14 + (up > 0 ? 4 : 0)} fontSize="13" fontWeight="700" textAnchor="middle" fill="#0F172A">{label}</text>
            {(causes[key] || []).map((c, i) => {
              const y = end - up * (18 + i * 20);
              return (
                <g key={i}>
                  <title>{c}</title>
                  <line x1={xAt(y) - 12} x2={xAt(y)} y1={y} y2={y} stroke="#94A3B8" />
                  <text x={xAt(y) - 16} y={y + 4} fontSize="11" textAnchor="end" fill="#334155">{cut(c, 20)}</text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
};

export default FishboneDiagram;
