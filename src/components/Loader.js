import React from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { PageSkeleton } from './ui';

/*
 * Page-level loading state. Shows the shape of a page (title, numbers,
 * table) with a spinner instead of a lone spinner, so the layout is there
 * straight away. `compact` keeps a small spinner for tight spots.
 */
const Loader = ({ message = 'Loading…', compact = false }) => {
  if (compact) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                 minHeight: 120, gap: 1.5 }} role="status">
        <CircularProgress size={32} thickness={4} />
        <Typography variant="body2" color="text.secondary">{message}</Typography>
      </Box>
    );
  }
  return <PageSkeleton text={message} />;
};

export default Loader;
