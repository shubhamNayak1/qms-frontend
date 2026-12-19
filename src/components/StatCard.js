import React from 'react';
import { Card, CardContent, Box, Typography, Avatar, Chip } from '@mui/material';

/**
 * Block #19 — a small inline sparkline rendered as a plain SVG polyline.
 * Keeps zero dependencies; the series is just an array of numbers.
 */
const Sparkline = ({ data, color = '#1976d2' }) => {
  if (!data || data.length < 2) return null;
  const w = 80, h = 20;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const step = w / (data.length - 1);
  const pts = data.map((v, i) =>
    `${(i * step).toFixed(1)},${(h - ((v - min) / span) * h).toFixed(1)}`
  ).join(' ');
  return (
    <svg width={w} height={h} style={{ display: 'block' }}>
      <polyline fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round"
                strokeLinejoin="round" points={pts} />
    </svg>
  );
};

const StatCard = ({ title, value, subtitle, icon, color = 'primary.main',
                   trend, spark, deltaPct, deltaLabel = 'vs prev 30d', goodWhen = 'up',
                   onClick }) => {
  // Block #19 — compute delta from a non-empty series if deltaPct not given.
  let computedDelta = deltaPct;
  if (computedDelta == null && Array.isArray(spark) && spark.length >= 2) {
    const first = spark[0];
    const last  = spark[spark.length - 1];
    computedDelta = first === 0
      ? (last === 0 ? 0 : 100)
      : Math.round(((last - first) / Math.abs(first)) * 100);
  }

  const clickable = typeof onClick === 'function';
  return (
    <Card
      onClick={clickable ? onClick : undefined}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      sx={clickable ? {
        cursor: 'pointer',
        transition: 'transform .12s ease, box-shadow .12s ease',
        '&:hover':        { transform: 'translateY(-1px)', boxShadow: 4 },
        '&:focus-visible':{ outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
      } : undefined}
    >
      <CardContent sx={{ p: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>{title}</Typography>
            <Typography variant="h4" fontWeight={700}>{value}</Typography>
            {subtitle && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>{subtitle}</Typography>}

            {/* Block #19 — sparkline + delta pill. */}
            {Array.isArray(spark) && spark.length >= 2 && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                <Sparkline data={spark} />
                {computedDelta != null && (
                  <Chip size="small" variant="outlined"
                        color={computedDelta === 0 ? 'default'
                          : (computedDelta > 0) === (goodWhen === 'up') ? 'success' : 'error'}
                        label={`${computedDelta > 0 ? '+' : ''}${computedDelta}% ${deltaLabel}`}
                        sx={{ fontSize: 10, height: 20 }} />
                )}
              </Box>
            )}

            {/* Legacy trend prop stays supported. */}
            {trend != null && trend !== 0 && !spark && (
              <Typography variant="caption" sx={{ color: trend > 0 ? 'success.main' : 'error.main', display: 'block', mt: 0.5 }}>
                {trend > 0 ? '▲' : '▼'} {Math.abs(trend)}% from last month
              </Typography>
            )}
          </Box>
          <Avatar sx={{ bgcolor: color, width: 48, height: 48 }}>{icon}</Avatar>
        </Box>
      </CardContent>
    </Card>
  );
};

export default StatCard;
