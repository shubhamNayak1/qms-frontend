import React from 'react';
import { Dialog, DialogTitle, DialogContent, Stack, Typography, Chip, Box } from '@mui/material';
import { useAuth } from '../store/AuthContext';

const SHORTCUTS = [
  { keys: ['/'],           label: 'Open global search' },
  { keys: ['n'],           label: 'Create a new record in the current module' },
  { keys: ['g', 'd'],      label: 'Go to Dashboard' },
  { keys: ['g', 'q'],      label: 'Go to QMS', product: 'QMS' },
  { keys: ['g', 'l'],      label: 'Go to LMS', product: 'LMS' },
  { keys: ['g', 'a'],      label: 'Go to Audit' },
  { keys: ['?'],           label: 'Toggle this help' },
  { keys: ['Esc'],         label: 'Close dialogs' },
];

const KeyboardShortcutsHelp = ({ open, onClose }) => {
  const { hasProduct } = useAuth();
  return (
  <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
    <DialogTitle>Keyboard shortcuts</DialogTitle>
    <DialogContent>
      <Stack spacing={1.5}>
        {SHORTCUTS.filter((s) => hasProduct(s.product)).map((s) => (
          <Box key={s.label} display="flex" justifyContent="space-between" alignItems="center">
            <Typography variant="body2">{s.label}</Typography>
            <Stack direction="row" spacing={0.5}>
              {s.keys.map((k, i) => (
                <Chip key={i} label={k} size="small"
                      sx={{ fontFamily: 'monospace', fontWeight: 600 }} />
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>
    </DialogContent>
  </Dialog>
  );
};

export default KeyboardShortcutsHelp;
