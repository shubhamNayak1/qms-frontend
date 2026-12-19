import React, { useCallback, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Button, TextField, Typography, Tooltip, Chip,
} from '@mui/material';

/**
 * Rows inside a QMS record are never deleted: they are voided with a reason
 * and stay on the record, struck through.
 *
 *   const [askReason, reasonDialog] = useVoidReason();
 *   const reason = await askReason({ title: 'Void line item #3', text: '…' });
 *   if (reason) await voidLineItemApi(..., reason);
 *   …
 *   return <>{…}{reasonDialog}</>;
 */
export const useVoidReason = () => {
  const [state, setState] = useState(null);      // { title, text, confirm }
  const [reason, setReason] = useState('');
  const resolver = useRef(null);

  const ask = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setReason('');
    setState({ confirm: 'Void', ...opts });
  }), []);

  const close = (value) => {
    resolver.current?.(value);
    resolver.current = null;
    setState(null);
  };

  const ok = reason.trim().length >= 3;
  const dialog = (
    <Dialog open={!!state} onClose={() => close(null)} maxWidth="xs" fullWidth>
      <DialogTitle>{state?.title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          {state?.text || 'The row stays on the record, struck through, with your name, the time and this reason.'}
        </DialogContentText>
        <TextField autoFocus fullWidth multiline minRows={2} label="Reason" required
                   value={reason} onChange={(e) => setReason(e.target.value)}
                   inputProps={{ maxLength: 1000 }}
                   helperText={ok ? ' ' : 'At least 3 characters'} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => close(null)}>Cancel</Button>
        <Button variant="contained" color="error" disabled={!ok} onClick={() => close(reason.trim())}>
          {state?.confirm}
        </Button>
      </DialogActions>
    </Dialog>
  );
  return [ask, dialog];
};

/** Style for a voided table row: greyed and struck through. */
export const voidedRowSx = (row) => (row?.voided
  ? { '& td': { color: 'text.disabled', textDecoration: 'line-through' },
      '& td:last-of-type, & td .void-note': { textDecoration: 'none' } }
  : undefined);

/** "Voided" chip with who / when / why on hover. */
export const VoidedChip = ({ row }) => {
  if (!row?.voided) return null;
  const when = row.voidedAt ? new Date(row.voidedAt).toLocaleString() : null;
  const title = row.voidReason
    ? `Voided by ${row.voidedBy || 'unknown'}${when ? ` on ${when}` : ''}: ${row.voidReason}`
    : 'Removed before reasons were recorded';
  return (
    <Tooltip title={title}>
      <Chip className="void-note" size="small" variant="outlined" label="Voided"
            sx={{ height: 20, fontSize: 11, textDecoration: 'none' }} />
    </Tooltip>
  );
};

/** One-line "Voided by … : reason" note, for places a tooltip is not enough. */
export const VoidedNote = ({ row }) => (row?.voided ? (
  <Typography className="void-note" variant="caption" color="text.secondary" component="div" sx={{ textDecoration: 'none' }}>
    {row.voidReason
      ? `Voided by ${row.voidedBy || 'unknown'}: ${row.voidReason}`
      : 'Removed before reasons were recorded'}
  </Typography>
) : null);
