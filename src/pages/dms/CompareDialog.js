import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { compareVersionsApi } from '../../api/dmsApi';

const LOOK = {
  ADDED:   { bg: '#ECFDF5', fg: '#065F46', sign: '+' },
  REMOVED: { bg: '#FEF2F2', fg: '#991B1B', sign: '−' },
  SAME:    { bg: 'transparent', fg: 'text.primary', sign: '' },
};

/** What changed between two versions: the details, then the text line by line. */
const CompareDialog = ({ ids, title, onClose }) => {
  const [c, setC] = useState(null);
  const [error, setError] = useState(null);
  const [a, b] = ids || [];
  useEffect(() => {
    if (!a || !b) return;
    setC(null); setError(null);
    compareVersionsApi(a, b).then(({ data }) => setC(data.data)).catch((err) => setError(err.response?.data?.message || 'The versions could not be compared.'));
  }, [a, b]);
  const same = c && !c.added && !c.removed;
  return (
    <Dialog open={!!ids} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{c ? `Version ${c.before} and version ${c.after}` : 'Compare versions'}
        <Typography variant="body2" color="text.secondary">{title}</Typography></DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!c && !error && <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress size={26} /></Box>}
        {c?.fields.length > 0 && (
          <Table size="small">
            <TableHead><TableRow>{['Detail', `Version ${c.before}`, `Version ${c.after}`].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>{c.fields.map((f) => <TableRow key={f.label}><TableCell>{f.label}</TableCell><TableCell>{f.before || '—'}</TableCell><TableCell>{f.after || '—'}</TableCell></TableRow>)}</TableBody>
          </Table>
        )}
        {c?.notes.map((n) => <Alert key={n} severity="info">{n}</Alert>)}
        {same && !c.notes.length && <Typography variant="body2">The text is the same in both versions.</Typography>}
        {c && !same && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Text: {c.added} line{c.added === 1 ? '' : 's'} added, {c.removed} removed</Typography>
            <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden', fontSize: 13 }}>
              {c.lines.map((l, i) => (l.kind === 'GAP' ? (
                <Box key={i} sx={{ px: 1.5, py: 0.5, bgcolor: 'grey.50', color: 'text.secondary', fontSize: 12 }}>{l.text} unchanged line{l.text === '1' ? '' : 's'}</Box>
              ) : (
                <Box key={i} sx={{ display: 'flex', px: 1.5, py: 0.25, bgcolor: LOOK[l.kind].bg, color: LOOK[l.kind].fg }}>
                  <Box sx={{ width: 18, flexShrink: 0, fontWeight: 700 }} aria-label={{ ADDED: 'added', REMOVED: 'removed' }[l.kind]}>{LOOK[l.kind].sign}</Box>
                  <Box sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', minWidth: 0 }}>{l.text || ' '}</Box>
                </Box>
              )))}
            </Box>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>Only text is compared. Pictures and layout are not.</Typography>
          </Box>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
};

export default CompareDialog;
