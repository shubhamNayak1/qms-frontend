import React from 'react';
import { Box, Card, CircularProgress, Grid, Skeleton, Typography } from '@mui/material';

/*
 * Placeholder in the shape of the dashboard, shown until every dashboard API
 * call has finished. Without it the page rendered at once with empty data
 * ("Nothing is waiting on you", 0 / 0 / 0) and then jumped as numbers arrived.
 */

const Block = ({ h, w = '100%', r = 1, sx }) => (
  <Skeleton variant="rounded" animation="wave" height={h} width={w} sx={{ borderRadius: r, ...sx }} />
);

const CardSkeleton = ({ title = '40%', children, sx }) => (
  <Card sx={{ p: 2.5, ...sx }}>
    <Block h={20} w={title} sx={{ mb: 0.75 }} />
    <Block h={12} w="60%" sx={{ mb: 2 }} />
    {children}
  </Card>
);

const Bars = ({ n = 5 }) => (
  <Box>
    {Array.from({ length: n }).map((_, i) => (
      <Box key={i} sx={{ mb: 1.5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Block h={10} w={`${35 + ((i * 17) % 30)}%`} />
          <Block h={10} w={20} />
        </Box>
        <Block h={10} w={`${95 - i * 12}%`} r={5} />
      </Box>
    ))}
  </Box>
);

const DashboardSkeleton = () => (
  <Box aria-busy="true" aria-live="polite">
    {/* Greeting card */}
    <Box sx={{ mb: 3, p: { xs: 2.5, sm: 3.5 }, borderRadius: 4, position: 'relative', overflow: 'hidden',
               background: 'linear-gradient(135deg, #1E4FA8 0%, #2F6FD6 100%)' }}>
      <Skeleton animation="wave" width={180} height={18} sx={{ bgcolor: 'rgba(255,255,255,.22)' }} />
      <Skeleton animation="wave" width={320} height={44} sx={{ bgcolor: 'rgba(255,255,255,.22)' }} />
      <Skeleton animation="wave" width={240} height={20} sx={{ bgcolor: 'rgba(255,255,255,.18)', mb: 2 }} />
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} variant="rounded" animation="wave" width={150} height={72}
                    sx={{ bgcolor: 'rgba(255,255,255,.16)', borderRadius: 2.5 }} />
        ))}
      </Box>
      <Box sx={{ position: 'absolute', right: 24, top: 24, display: 'flex', alignItems: 'center', gap: 1, color: '#fff' }}>
        <CircularProgress size={18} thickness={5} sx={{ color: '#fff' }} />
        <Typography variant="caption" sx={{ fontWeight: 600, opacity: 0.9 }}>Loading your dashboard…</Typography>
      </Box>
    </Box>

    <Grid container spacing={2.5} sx={{ mb: 3 }}>
      <Grid item xs={12} lg={8} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {/* Quality at a glance: 2 × 3 KPIs */}
        <Card sx={{ p: 2.5 }}>
          <Block h={20} w="30%" sx={{ mb: 2 }} />
          <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Box key={i}>
                <Block h={12} w="55%" sx={{ mb: 1 }} />
                <Block h={30} w="35%" sx={{ mb: 0.75 }} />
                <Block h={10} w="70%" />
              </Box>
            ))}
          </Box>
        </Card>
        {/* Raised vs closed */}
        <CardSkeleton title="25%"><Block h={210} r={2} /></CardSkeleton>
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}><CardSkeleton><Bars n={5} /></CardSkeleton></Grid>
          <Grid item xs={12} md={6}><CardSkeleton><Bars n={3} /></CardSkeleton></Grid>
        </Grid>
      </Grid>

      <Grid item xs={12} lg={4} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {/* My schedule */}
        <CardSkeleton title="35%">
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1, mb: 2 }}>
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={i} variant="circular" animation="wave" width={26} height={26} sx={{ mx: 'auto' }} />
            ))}
          </Box>
          {[0, 1, 2, 3].map((i) => (
            <Box key={i} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', mb: 1.25 }}>
              <Block h={40} w={44} r={1.5} />
              <Box sx={{ flex: 1 }}>
                <Block h={12} w="80%" sx={{ mb: 0.5 }} />
                <Block h={10} w="55%" />
              </Box>
            </Box>
          ))}
        </CardSkeleton>
        <CardSkeleton title="45%"><Block h={120} r={2} /></CardSkeleton>
      </Grid>
    </Grid>

    {/* Across the system */}
    <Block h={12} w={140} sx={{ mb: 1.25 }} />
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' } }}>
      {[0, 1, 2].map((i) => (
        <CardSkeleton key={i} title="35%">
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2 }}>
            {[0, 1, 2, 3].map((j) => (
              <Box key={j}>
                <Block h={10} w="60%" sx={{ mb: 0.75 }} />
                <Block h={24} w="40%" />
              </Box>
            ))}
          </Box>
        </CardSkeleton>
      ))}
    </Box>
  </Box>
);

export default DashboardSkeleton;
