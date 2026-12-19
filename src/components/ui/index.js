/*
 * Shared page building blocks (dashboard redesign, 2026-12-19).
 *
 * Every module page is assembled from the same few pieces so the app reads
 * as one product: a PageHeader (components/PageHeader), a KpiStrip of the
 * page's headline numbers, a Segmented control for "whose / which" views,
 * Panels for charts and side content, and the DataTable for lists.
 */
import React from 'react';
import { Box, Card, Typography, ButtonBase, Tooltip, Skeleton, CircularProgress, TableRow, TableCell } from '@mui/material';
import { ArrowUpward, ArrowDownward, ErrorOutline } from '@mui/icons-material';

export const UI = {
  series1: '#257de0',
  series2: '#f47230',
  critical: '#B91C1C',
  criticalBg: '#FEF2F2',
  criticalBorder: '#FECACA',
  warning: '#B45309',
  good: '#047857',
  hairline: '#EEF0F4',
  subtle: '#F7F9FC',
};

/** Titled content card used for charts, lists and side content. */
export const Panel = ({ title, subtitle, action, children, sx, bodySx, loading, loadingRows = 4 }) => (
  <Card sx={{ height: '100%', ...sx }}>
    <Box sx={{ px: 2.5, pt: 2.25, pb: 2.25, ...bodySx }}>
      {(title || action) && (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 2, gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {title && (typeof title === 'string'
              ? <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{title}</Typography>
              : title)}
            {subtitle && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>{subtitle}</Typography>}
          </Box>
          {action}
        </Box>
      )}
      {loading ? <BarsSkeleton rows={loadingRows} /> : children}
    </Box>
  </Card>
);

export const Spark = ({ data, color = UI.series1, width = 72, height = 22 }) => {
  if (!data || data.length < 2) return null;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => `${(i * width) / (data.length - 1)},${height - 2 - (v / max) * (height - 4)}`).join(' ');
  return (
    <svg width={width} height={height} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

/** One headline number: small label with icon, big value, context line. */
export const Kpi = ({ icon, label, value, note, delta, goodWhen = 'up', spark, sparkColor, tone, onClick, active }) => {
  const good = delta == null || delta === 0 ? null : (delta > 0) === (goodWhen === 'up');
  const showTone = tone && value !== 0 && value !== '0';
  return (
    <Box onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
         onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
         sx={{ p: { xs: 1.5, sm: 2.25 }, minWidth: 0, height: '100%', cursor: onClick ? 'pointer' : 'default',
               borderRadius: 2, position: 'relative', bgcolor: active ? '#EFF5FF' : 'transparent',
               boxShadow: active ? 'inset 0 -2px 0 #1565C0' : 'none',
               transition: 'background-color .12s', '&:hover': onClick ? { bgcolor: active ? '#EFF5FF' : UI.subtle } : {},
               '&:focus-visible': { outline: '2px solid #1565C0', outlineOffset: -2 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: tone || 'text.secondary', mb: 0.75 }}>
        {icon && React.cloneElement(icon, { sx: { fontSize: 17 } })}
        <Typography variant="caption" fontWeight={700} noWrap
                    sx={{ letterSpacing: '.04em', textTransform: 'uppercase', color: 'text.secondary', fontSize: { xs: 10.5, sm: 12 } }}>
          {label}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 1 }}>
        <Typography sx={{ fontSize: { xs: 24, sm: 30 }, fontWeight: 800, lineHeight: 1.1, color: showTone ? tone : 'text.primary' }}>
          {value}
        </Typography>
        {spark && <Box sx={{ display: { xs: 'none', sm: 'block' } }}><Spark data={spark} color={sparkColor} /></Box>}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5, minHeight: 20 }}>
        {delta != null && delta !== 0 && (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', color: good ? UI.good : UI.critical }}>
            {delta > 0 ? <ArrowUpward sx={{ fontSize: 13 }} /> : <ArrowDownward sx={{ fontSize: 13 }} />}
            <Typography variant="caption" fontWeight={700}>{Math.abs(delta)}%</Typography>
          </Box>
        )}
        <Typography variant="caption" color="text.secondary" noWrap>{note}</Typography>
      </Box>
    </Box>
  );
};

/**
 * A card holding a row of Kpis separated by hairlines. `columns` is the
 * number per row on desktop (2 per row on phones).
 */
export const KpiStrip = ({ title, caption, action, items = [], columns, loading, loadingCount }) => {
  const cols = columns || Math.min(items.length || loadingCount || 5, 6) || 1;
  return (
    <Card>
      {(title || action) && (
        <Box sx={{ px: 2.5, pt: 2, display: 'flex', alignItems: 'baseline', gap: 1 }}>
          {title && <Typography variant="h6">{title}</Typography>}
          {caption && <Typography variant="caption" color="text.secondary">{caption}</Typography>}
          {action && <Box sx={{ ml: 'auto' }}>{action}</Box>}
        </Box>
      )}
      <Box sx={{
        display: 'grid', p: 0.75,
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${cols}, minmax(0, 1fr))` },
        gap: 0.5,
      }}>
        {loading
          ? Array.from({ length: loadingCount || items.length || cols }).map((_, i) => <KpiSkeleton key={i} />)
          : items.map(({ key, ...k }) => <Kpi key={key || k.label} {...k} />)}
      </Box>
    </Card>
  );
};

/**
 * Pill-style segmented control with optional counts — for "whose" views
 * (Waiting on me / Raised by me / All) and module switches.
 */
export const Segmented = ({ value, onChange, options, size = 'md', ariaLabel }) => (
  <Box role="tablist" aria-label={ariaLabel}
       sx={{ display: 'inline-flex', p: 0.5, gap: 0.5, bgcolor: '#EEF1F6', borderRadius: 2.5, maxWidth: '100%', overflowX: 'auto' }}>
    {options.map((o) => {
      const sel = o.value === value;
      return (
        <ButtonBase key={o.value} role="tab" aria-selected={sel} onClick={() => onChange(o.value)}
                    sx={{ px: size === 'sm' ? 1.25 : 1.75, py: size === 'sm' ? 0.5 : 0.75, borderRadius: 2, gap: 0.75,
                          whiteSpace: 'nowrap', fontWeight: 600, fontSize: size === 'sm' ? 13 : 14,
                          color: sel ? 'text.primary' : 'text.secondary',
                          bgcolor: sel ? 'background.paper' : 'transparent',
                          boxShadow: sel ? '0 1px 2px rgba(16,24,40,.08), 0 1px 6px rgba(16,24,40,.06)' : 'none',
                          transition: 'background-color .12s, color .12s',
                          '&:hover': { color: 'text.primary' } }}>
          {o.icon && React.cloneElement(o.icon, { sx: { fontSize: 17 } })}
          {o.label}
          {o.count != null && (
            <Box component="span"
                 sx={{ minWidth: 20, px: 0.75, py: 0.1, borderRadius: 5, fontSize: 12, fontWeight: 700, textAlign: 'center',
                       bgcolor: o.tone === 'alert' && o.count > 0 ? UI.criticalBg : sel ? '#E8F0FE' : '#E3E7EE',
                       color: o.tone === 'alert' && o.count > 0 ? UI.critical : sel ? '#1565C0' : 'text.secondary' }}>
              {o.count}
            </Box>
          )}
        </ButtonBase>
      );
    })}
  </Box>
);

const fmtShort = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** Due date cell: overdue in red with a label, soon in amber, closed muted. */
export const DueCell = ({ meta }) => {
  if (!meta?.deadline) return <Typography variant="body2" color="text.disabled">—</Typography>;
  const d = meta.daysLeft;
  if (!meta.open) return <Typography variant="body2" color="text.secondary" noWrap>{fmtShort(meta.deadline)}</Typography>;
  if (meta.overdue) {
    return (
      <Tooltip title={`Target date ${fmtShort(meta.deadline)}`}>
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, color: UI.critical, whiteSpace: 'nowrap' }}>
          <ErrorOutline sx={{ fontSize: 15 }} />
          <Typography variant="body2" fontWeight={700}>{-d} day{d === -1 ? '' : 's'} late</Typography>
        </Box>
      </Tooltip>
    );
  }
  return (
    <Tooltip title={`Target date ${fmtShort(meta.deadline)}`}>
      <Box sx={{ whiteSpace: 'nowrap' }}>
        <Typography variant="body2" fontWeight={d <= 7 ? 700 : 500} sx={{ color: d <= 7 ? UI.warning : 'text.primary' }}>
          {d === 0 ? 'Due today' : d === 1 ? 'Tomorrow' : `In ${d} days`}
        </Typography>
        <Typography variant="caption" color="text.secondary">{fmtShort(meta.deadline)}</Typography>
      </Box>
    </Tooltip>
  );
};

/** Friendly empty state for lists and panels. */
export const EmptyState = ({ icon, title, text, action }) => (
  <Box sx={{ py: 6, px: 2, textAlign: 'center' }}>
    {icon && <Box sx={{ color: '#C3CAD6', mb: 1, '& svg': { fontSize: 44 } }}>{icon}</Box>}
    {title && <Typography variant="subtitle1" fontWeight={700}>{title}</Typography>}
    {text && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 420, mx: 'auto' }}>{text}</Typography>}
    {action && <Box sx={{ mt: 2 }}>{action}</Box>}
  </Box>
);

/* ── Loading placeholders (page-shaped skeletons) ──────────────────────
 * Shown until a page's data has arrived, so the layout is visible at once
 * and nothing reads as "0" or "No records" while it is still loading. */

const Bone = ({ h, w = '100%', r = 1, sx }) => (
  <Skeleton variant="rounded" animation="wave" height={h} width={w} sx={{ borderRadius: r, ...sx }} />
);

export const KpiSkeleton = () => (
  <Box sx={{ p: { xs: 1.5, sm: 2.25 } }} aria-hidden="true">
    <Bone h={12} w="55%" sx={{ mb: 1 }} />
    <Bone h={28} w="35%" sx={{ mb: 0.75 }} />
    <Bone h={10} w="70%" />
  </Box>
);

export const BarsSkeleton = ({ rows = 4 }) => (
  <Box aria-hidden="true">
    {Array.from({ length: rows }).map((_, i) => (
      <Box key={i} sx={{ mb: 1.4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Bone h={10} w={`${35 + ((i * 17) % 30)}%`} />
          <Bone h={10} w={22} />
        </Box>
        <Bone h={10} w={`${92 - i * 13}%`} r={5} />
      </Box>
    ))}
  </Box>
);

/** Table-shaped placeholder: header row plus `rows` rows of `cols` cells. */
export const TableSkeleton = ({ rows = 6, cols = 5 }) => (
  <Card aria-hidden="true">
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 2, px: 2, py: 1.5,
               bgcolor: UI.subtle, borderBottom: `1px solid ${UI.hairline}` }}>
      {Array.from({ length: cols }).map((_, i) => <Bone key={i} h={10} w="60%" />)}
    </Box>
    {Array.from({ length: rows }).map((_, r) => (
      <Box key={r} sx={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 2, px: 2, py: 1.6,
                         borderBottom: r < rows - 1 ? `1px solid ${UI.hairline}` : 'none' }}>
        {Array.from({ length: cols }).map((_, c) => <Bone key={c} h={12} w={`${50 + ((r * 7 + c * 13) % 45)}%`} />)}
      </Box>
    ))}
  </Card>
);

/** Settings-page placeholder: label on the left, control on the right. */
export const SettingsSkeleton = ({ sections = 2, rows = 3 }) => (
  <Box aria-hidden="true">
    {Array.from({ length: sections }).map((_, s) => (
      <Card key={s} sx={{ mb: 2.5 }}>
        <Box sx={{ px: 3, py: 2.25, borderBottom: `1px solid ${UI.hairline}` }}>
          <Bone h={18} w="30%" sx={{ mb: 0.75 }} />
          <Bone h={10} w="55%" />
        </Box>
        {Array.from({ length: rows }).map((_, r) => (
          <Box key={r} sx={{ display: 'grid', gap: 3, px: 3, py: 2,
                             gridTemplateColumns: { xs: '1fr', md: 'minmax(220px, 320px) 1fr' } }}>
            <Box><Bone h={12} w="50%" sx={{ mb: 0.5 }} /><Bone h={10} w="80%" /></Box>
            <Bone h={36} w="70%" />
          </Box>
        ))}
      </Card>
    ))}
  </Box>
);

/** Small "Loading…" line with a spinner, placed above a skeleton. */
export const LoadingNote = ({ text = 'Loading…' }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, color: 'text.secondary' }} role="status">
    <CircularProgress size={16} thickness={5} />
    <Typography variant="caption" fontWeight={600}>{text}</Typography>
  </Box>
);

/**
 * Generic page placeholder: title, a strip of numbers and a table. Used
 * while a page's code or its first data is loading.
 */
export const PageSkeleton = ({ text = 'Loading…', kpis = 4, table = true, cols = 5, header = true }) => (
  <Box aria-busy="true">
    <LoadingNote text={text} />
    {header && (
      <>
        <Bone h={14} w={160} sx={{ mb: 1 }} />
        <Bone h={28} w={260} sx={{ mb: 0.75 }} />
        <Bone h={12} w={380} sx={{ mb: 3, maxWidth: '90%' }} />
      </>
    )}
    {kpis > 0 && (
      <Card sx={{ mb: 2.5 }}>
        <Box sx={{ display: 'grid', p: 0.75, gap: 0.5,
                   gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${kpis}, minmax(0, 1fr))` } }}>
          {Array.from({ length: kpis }).map((_, i) => <KpiSkeleton key={i} />)}
        </Box>
      </Card>
    )}
    {table && <TableSkeleton cols={cols} />}
  </Box>
);

/** Placeholder list rows (no card) — for inside an existing card or panel. */
export const RowsSkeleton = ({ rows = 4, avatar = false }) => (
  <Box aria-busy="true" sx={{ py: 1 }}>
    {Array.from({ length: rows }).map((_, i) => (
      <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.1,
                         borderBottom: i < rows - 1 ? `1px solid ${UI.hairline}` : 'none' }}>
        {avatar && <Skeleton variant="circular" animation="wave" width={28} height={28} />}
        <Box sx={{ flex: 1 }}>
          <Bone h={12} w={`${55 + ((i * 13) % 35)}%`} sx={{ mb: 0.6 }} />
          <Bone h={10} w={`${30 + ((i * 7) % 25)}%`} />
        </Box>
        <Bone h={22} w={64} r={3} />
      </Box>
    ))}
  </Box>
);

/** Placeholder rows to drop inside an existing <TableBody>. */
export const SkeletonTableRows = ({ rows = 5, cols = 4 }) => (
  <>
    {Array.from({ length: rows }).map((_, r) => (
      <TableRow key={`sk-${r}`} aria-hidden="true">
        {Array.from({ length: cols }).map((__, c) => (
          <TableCell key={c}><Bone h={12} w={`${50 + ((r * 7 + c * 13) % 45)}%`} /></TableCell>
        ))}
      </TableRow>
    ))}
  </>
);
