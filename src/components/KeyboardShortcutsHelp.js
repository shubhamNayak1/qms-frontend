import React from 'react';
import { Dialog, DialogTitle, DialogContent, Stack, Typography, Chip, Box } from '@mui/material';

const SHORTCUTS = [
  { keys: ['/'],           label: 'Open global search' },
  { keys: ['n'],           label: 'Create a new record in the current module' },
  { keys: ['g', 'd'],      label: 'Go to Dashboard' },
  { keys: ['g', 'q'],      label: 'Go to QMS' },
  { keys: ['g', 'l'],      label: 'Go to LMS' },
  { keys: ['g', 'a'],      label: 'Go to Audit' },
  { keys: ['?'],           label: 'Toggle this help' },
  { keys: ['Esc'],         label: 'Close dialogs' },
];

const KeyboardShortcutsHelp = ({ open, onClose }) => (
  <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
    <DialogTitle>Keyboard shortcuts</DialogTitle>
    <DialogContent>
      <Stack spacing={1.5}>
        {SHORTCUTS.map((s) => (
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

export default KeyboardShortcutsHelp;
