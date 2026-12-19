import React from 'react';
import { Box } from '@mui/material';
import { tokens } from '../theme';

/*
 * RecordNumber — monospace rendering for record IDs (CC-202612-0001,
 * MAC-202612-0001, etc.) so they align visually in list columns and
 * the trailing zeros stay comparable at a glance. Use this anywhere a
 * generated record number is rendered; never fall back to a plain
 * span inside a Typography.
 */
const RecordNumber = ({ value, sx }) => (
  <Box
    component="span"
    sx={{
      fontFamily:     tokens.font.familyMono,
      fontSize:       tokens.font.size.body,
      fontVariantNumeric: 'tabular-nums',
      color:          tokens.color.textPrimary,
      whiteSpace:     'nowrap',
      ...sx,
    }}
  >
    {value || '—'}
  </Box>
);

export default RecordNumber;
