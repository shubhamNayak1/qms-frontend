import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog, DialogContent, TextField, List, ListItemButton, ListItemText,
  Box, Chip, Typography, Stack
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { globalSearchApi } from '../api/searchApi';
import { useAuth } from '../store/AuthContext';

/**
 * Block #28 — global-search palette.
 *
 * Opens on Cmd+K (macOS) or Ctrl+K anywhere in the app. Debounced server
 * search; result-type filters along the top; arrow-key navigation; Enter
 * navigates and Esc closes.
 *
 * The listener registers on `document` so inputs with their own stopPropagation
 * still surface the shortcut.
 */
const RECENT_KEY = 'recent-searches';
const KINDS = ['CAPA', 'DEVIATION', 'INCIDENT', 'DOC'];

const OPEN_EVENT = 'open-global-search';
export const openGlobalSearch = () => window.dispatchEvent(new Event(OPEN_EVENT));

const readRecent = () => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; }
  catch { return []; }
};

const pushRecent = (query) => {
  if (!query) return;
  try {
    const list = [query, ...readRecent().filter(q => q !== query)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* storage denied */ }
};

const GlobalSearchPalette = () => {
  const [open, setOpen]         = useState(false);
  const [q, setQ]               = useState('');
  const [hits, setHits]         = useState([]);
  const [filters, setFilters]   = useState([]);
  const [cursor, setCursor]     = useState(0);
  const timerRef                = useRef();
  const navigate                = useNavigate();
  const { hasArea }             = useAuth();
  const kinds                   = KINDS.filter(hasArea);

  const close = useCallback(() => { setOpen(false); setQ(''); setHits([]); setCursor(0); }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(v => !v);
      } else if (e.key === 'Escape' && open) {
        close();
      }
    };
    const show = () => setOpen(true);
    document.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_EVENT, show); };
  }, [open, close]);

  // debounce 220ms
  useEffect(() => {
    if (!open) return;
    clearTimeout(timerRef.current);
    if (!q.trim()) { setHits([]); return; }
    timerRef.current = setTimeout(async () => {
      try {
        const res = await globalSearchApi(q.trim(), filters.length ? filters : undefined);
        setHits(res.data?.data?.hits || []);
        setCursor(0);
      } catch { setHits([]); }
    }, 220);
    return () => clearTimeout(timerRef.current);
  }, [q, filters, open]);

  const choose = useCallback((hit) => {
    pushRecent(q.trim());
    close();
    if (hit?.deepLink) navigate(hit.deepLink);
  }, [q, close, navigate]);

  const handleKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, hits.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter' && hits[cursor]) { e.preventDefault(); choose(hits[cursor]); }
  };

  const toggle = (k) => setFilters(f => f.includes(k) ? f.filter(x => x !== k) : [...f, k]);

  const recent = useMemo(readRecent, [open]);

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm"
            aria-labelledby="global-search-title"
            PaperProps={{ sx: { position: 'absolute', top: 60 }, role: 'dialog' }}>
      <DialogContent sx={{ p: 2 }}>
        <Typography id="global-search-title" variant="srOnly" sx={{ position: 'absolute', left: -9999 }}>
          Global search
        </Typography>
        <TextField
          autoFocus fullWidth value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Search records, documents…"
          size="small"
          inputProps={{ 'aria-label': 'Search records and documents', role: 'combobox', 'aria-expanded': hits.length > 0 }}
        />
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', gap: 0.5 }}>
          {kinds.length > 1 && kinds.map(k => (
            <Chip key={k} label={k} size="small"
                  color={filters.includes(k) ? 'primary' : 'default'}
                  onClick={() => toggle(k)} />
          ))}
        </Stack>

        {hits.length > 0 && (
          <List dense sx={{ mt: 2, maxHeight: 400, overflow: 'auto' }}>
            {hits.map((h, i) => (
              <ListItemButton key={`${h.kind}:${h.id}`}
                              selected={i === cursor}
                              onMouseEnter={() => setCursor(i)}
                              onClick={() => choose(h)}>
                <Box sx={{ minWidth: 100 }}>
                  <Chip label={h.kind} size="small" />
                </Box>
                <ListItemText
                  primary={<Typography variant="body2">{h.recordNumber || '—'} · {h.title}</Typography>}
                  secondary={h.status}
                />
              </ListItemButton>
            ))}
          </List>
        )}

        {q.trim() === '' && recent.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary">Recent</Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexWrap: 'wrap', gap: 0.5 }}>
              {recent.map(r => (
                <Chip key={r} label={r} size="small" variant="outlined" onClick={() => setQ(r)} />
              ))}
            </Stack>
          </Box>
        )}

        {q.trim() && hits.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            No results.
          </Typography>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default GlobalSearchPalette;
