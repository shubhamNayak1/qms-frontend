import React from 'react';
import { Typography } from '@mui/material';
import { extraRequired } from './liveWorkflow';

/** Names the fields an admin made required for this step in the workflow designer. */
const ExtraRequiredNote = ({ record, form }) => {
  const fields = extraRequired(record, form);
  if (fields.length === 0) return null;
  return (
    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
      Also required at this step: <strong>{fields.map((f) => f.label).join(', ')}</strong>
    </Typography>
  );
};

export default ExtraRequiredNote;
