import React from 'react';
import { Box } from '@mui/material';
import { tokens } from '../theme';

/*
 * StatusChip — the one place every status pill in the app is rendered.
 * Pass a QmsStatus / lifecycle code; the component picks the semantic
 * colour from tokens.status. Never render a status chip inline — if a
 * status value isn't mapped here, add it to STATUS_MAP so it stays
 * consistent across modules.
 */

// Status code → semantic token key. Add here when a new status appears.
const STATUS_MAP = {
  // Shared QMS lifecycle
  DRAFT:                     'draft',
  CANCELLED:                 'draft',
  REOPENED:                  'draft',
  PENDING_REVIEW:            'pending',
  PENDING_HOD:               'pending',
  PENDING_QA_REVIEW:         'pending',
  PENDING_DEPT_COMMENT:      'pending',
  PENDING_RA_REVIEW:         'pending',
  PENDING_CUSTOMER_COMMENT:  'pending',
  PENDING_SITE_HEAD:         'pending',
  PENDING_HEAD_QA:           'pending',
  PENDING_INVESTIGATION:     'pending',
  PENDING_ATTACHMENTS:       'pending',
  PENDING_VERIFICATION:      'pending',
  PENDING_VERIFICATION_REVIEW:'pending',
  PENDING_CLOSURE:           'pending',
  PENDING_CLOSURE_HOD:       'pending',
  PENDING_FINAL_CLOSURE:     'pending',
  IN_PROGRESS:               'progress',
  APPROVED:                  'approved',
  CLOSED:                    'approved',
  COMPLETED:                 'approved',
  ACTIVE:                    'approved',
  PUBLISHED:                 'approved',
  REJECTED:                  'rejected',
  OVERDUE:                   'overdue',
  // DMS / LMS
  OBSOLETE:                  'draft',
  ARCHIVED:                  'draft',
  EXPIRED:                   'rejected',
  REVOKED:                   'rejected',
};

// Readable stage names — one style everywhere ("Pending QA evaluation"),
// matching the stage cards and the stepper.
export const STATUS_TEXT = {
  DRAFT: 'Draft', REOPENED: 'Reopened', CANCELLED: 'Cancelled', REJECTED: 'Rejected', CLOSED: 'Closed',
  PENDING_REVIEW: 'Pending peer review', PENDING_HOD: 'Pending HOD assessment',
  PENDING_QA_REVIEW: 'Pending QA evaluation', PENDING_DEPT_COMMENT: 'Pending dept comments',
  PENDING_RA_REVIEW: 'Pending RA evaluation', PENDING_CUSTOMER_COMMENT: 'Pending customer comment',
  PENDING_SITE_HEAD: 'Pending Site Head', PENDING_HEAD_QA: 'Pending Head QA approval',
  PENDING_INVESTIGATION: 'Pending QA investigation', PENDING_ATTACHMENTS: 'Pending dept attachments',
  PENDING_VERIFICATION: 'Pending verification', PENDING_VERIFICATION_REVIEW: 'Pending verification review',
  PENDING_CLOSURE: 'Pending closure by initiator', PENDING_CLOSURE_HOD: 'Pending HOD closure', PENDING_FINAL_CLOSURE: 'Pending final closure',
  EFFECTIVENESS_PENDING: 'Effectiveness check due', EFFECTIVENESS_REVIEW: 'Effectiveness review',
  EFFECTIVENESS_VERIFIED: 'Effectiveness verified', EFFECTIVENESS_FAILED: 'Not effective', DEVIATION_SPAWNED: 'Deviation raised', IN_PROGRESS: 'In progress',
};
export const statusText = (status) => {
  const k = String(status || '').toUpperCase();
  return STATUS_TEXT[k] || (k ? k.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : '—');
};

const StatusChip = ({ status, label, overdue, size = 'small' }) => {
  // If `overdue` is true, override whatever the status says — the
  // audit-urgency signal beats the lifecycle one.
  const key  = overdue ? 'overdue' : STATUS_MAP[String(status || '').toUpperCase()] || 'draft';
  const tok  = tokens.status[key];
  const text = label || (overdue ? tok.label : statusText(status));

  const dense = size === 'small';
  return (
    <Box
      component="span"
      sx={{
        display:        'inline-flex',
        alignItems:     'center',
        gap:            0.5,
        px:             dense ? 1 : 1.25,
        py:             dense ? 0.25 : 0.5,
        fontSize:       dense ? 11 : 12,
        fontWeight:     600,
        letterSpacing:  0.3,
        textTransform:  'uppercase',
        lineHeight:     1.4,
        bgcolor:        tok.bg,
        color:          tok.fg,
        border:         tok.border ? `1px solid ${tok.border}` : 'none',
        borderRadius:   `${tokens.radius.chip}px`,
        whiteSpace:     'nowrap',
      }}
    >
      {text}
    </Box>
  );
};

export default StatusChip;
