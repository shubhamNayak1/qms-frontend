import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, IconButton, List, ListItemButton, ListItemText, Popover, TextField, Tooltip, Typography } from '@mui/material';
import { Close as CloseIcon, BookmarkBorder as SavedIcon } from '@mui/icons-material';
import { endSearchApi, getSearchesApi, saveSearchApi } from '../../api/dmsApi';

/** One's own searches. `current` is what the page shows now, or null when nothing is searched for. */
const SavedSearches = ({ current, onChoose }) => {
  const [anchor, setAnchor] = useState(null);
  const [list, setList] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const open = !!anchor;
  useEffect(() => { if (open) { setError(null); setName(''); getSearchesApi().then(({ data }) => setList(data.data || [])).catch(() => { setList([]); setError('The searches could not be loaded.'); }); } }, [open]);
  const run = async (call) => {
    setError(null);
    try { const { data } = await call(); setList(data.data || []); setName(''); } catch (err) { setError(err.response?.data?.message || 'This was not saved.'); }
  };
  return (
    <>
      <Button size="small" variant="outlined" startIcon={<SavedIcon />} onClick={(e) => setAnchor(e.currentTarget)}>Saved searches</Button>
      <Popover open={open} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Box sx={{ p: 2, width: 320, maxWidth: '90vw', display: 'grid', gap: 1.5 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {list && !list.length && <Typography variant="body2" color="text.secondary">You have no saved searches yet.</Typography>}
          {list?.length > 0 && (
            <List dense disablePadding sx={{ maxHeight: 280, overflow: 'auto' }}>
              {list.map((s) => (
                <Box key={s.id} sx={{ display: 'flex', alignItems: 'center' }}>
                  <ListItemButton sx={{ borderRadius: 1 }} onClick={() => { try { onChoose(JSON.parse(s.query)); setAnchor(null); } catch { setError('This search can no longer be used.'); } }}>
                    <ListItemText primary={s.name} />
                  </ListItemButton>
                  <Tooltip title="Remove from my list"><IconButton size="small" aria-label={`Remove ${s.name}`} onClick={() => run(() => endSearchApi(s.id))}><CloseIcon fontSize="small" /></IconButton></Tooltip>
                </Box>
              ))}
            </List>
          )}
          {current ? (
            <Box component="form" sx={{ display: 'flex', gap: 1 }} onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => saveSearchApi(name.trim(), JSON.stringify(current))); }}>
              <TextField size="small" fullWidth label="Name for this search" value={name} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 100 }} />
              <Button type="submit" variant="contained" disabled={!name.trim()}>Save</Button>
            </Box>
          ) : <Typography variant="caption" color="text.secondary">Search or filter first, then save it here.</Typography>}
        </Box>
      </Popover>
    </>
  );
};

export default SavedSearches;
