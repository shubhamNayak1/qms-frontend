/*
 * Shared page building blocks (dashboard redesign, 2026-12-19).
 *
 * Every module page is assembled from the same few pieces so the app reads
 * as one product: a PageHeader (components/PageHeader), a KpiStrip of the
 * page's headline numbers, a Segmented control for "whose / which" views,
 * Panels for charts and side content, and the DataTable for lists.
 */
import React from 'react';
import { Box, Card, Typography, ButtonBase, Tooltip } from '@mui/material';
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
export const Panel = ({ title, subtitle, action, children, sx, bodySx }) => (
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
      {children}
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
export const KpiStrip = ({ title, caption, action, items = [], columns }) => {
  const cols = columns || Math.min(items.length, 6) || 1;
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
        {items.map(({ key, ...k }) => <Kpi key={key || k.label} {...k} />)}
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
