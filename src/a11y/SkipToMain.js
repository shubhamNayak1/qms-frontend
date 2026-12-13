import React from 'react';
import { Box } from '@mui/material';

/**
 * Block #30 — "Skip to main content" link.
 *
 * A keyboard user tabbing into the page hits dozens of nav items before
 * reaching page content. This link is the first focusable element and
 * jumps the caret straight to the <main id="main-content"> region.
 * Visible on focus only (sr-only until Tab lands on it).
 */
const SkipToMain = () => (
  <Box
    component="a"
    href="#main-content"
    sx={{
      position: 'absolute',
      top: 8, left: 8, zIndex: 2000,
      bgcolor: 'primary.main', color: 'primary.contrastText',
      px: 2, py: 1, borderRadius: 1, textDecoration: 'none', fontWeight: 600,
      transform: 'translateY(-150%)',
      transition: 'transform 0.15s',
      '&:focus': { transform: 'translateY(0)' },
      '&:focus-visible': { outline: '2px solid white', outlineOffset: 2 },
    }}
  >
    Skip to main content
  </Box>
);

export default SkipToMain;
