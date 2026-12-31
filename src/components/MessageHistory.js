import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, List, ListItemButton, Typography } from '@mui/material';
import { getMessagesApi, markAllMessagesReadApi, markMessageReadApi } from '../api/notificationApi';
import { formatDateTime } from '../utils/helpers';
import { ROUTES } from '../utils/constants';
import { statusText } from './StatusChip';

const RECORD_ROUTES = {
  CAPA: ROUTES.QMS_CAPA, DEVIATION: ROUTES.QMS_DEVIATION, INCIDENT: ROUTES.QMS_INCIDENT,
  MARKET_COMPLAINT: ROUTES.QMS_MARKET_COMPLAINT, CHANGE_CONTROL: ROUTES.QMS_CHANGE_CONTROL,
};

const target = (m) => {
  if (RECORD_ROUTES[m.recordType] && m.recordId) return `${RECORD_ROUTES[m.recordType]}?record=${m.recordId}`;
  return m.url?.startsWith('/') ? m.url : null;
};

// "CAPA-202612-0001 → PENDING_HOD" reads as "CAPA-202612-0001 → Pending HOD".
const title = (m) => m.title.replace(/→ ([A-Z_]+)$/, (_, s) => `→ ${statusText(s)}`);

/** What happened earlier: status changes, mentions and document messages. Reading one marks it read; none disappears. */
const MessageHistory = ({ onOpen }) => {
  const [rows, setRows] = useState([]);
  const [next, setNext] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback((page) => {
    setLoading(true);
    getMessagesApi(page)
      .then(({ data }) => {
        const d = data?.data || {};
        setRows((r) => (page === 0 ? d.content || [] : [...r, ...(d.content || [])]));
        setMore(d.last === false);
        setNext(page + 1);
        setError(null);
      })
      .catch((e) => setError(e.response?.data?.message || 'The messages could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(0), [load]);

  const now = () => new Date().toISOString();
  const read = (m) => {
    if (!m.readAt) {
      markMessageReadApi(m.id).then(() => setRows((r) => r.map((x) => (x.id === m.id ? { ...x, readAt: now() } : x)))).catch(() => {});
    }
    const to = target(m);
    if (to) onOpen(to);
  };
  const readAll = () => markAllMessagesReadApi()
    .then(() => setRows((r) => r.map((x) => ({ ...x, readAt: x.readAt || now() }))))
    .catch((e) => setError(e.response?.data?.message || 'The messages could not be marked as read.'));

  const unread = rows.filter((m) => !m.readAt).length;
  return (
    <Box sx={{ flex: 1, overflow: 'auto', px: 1.5, py: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 0.5, mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
          {unread ? `${unread} unread` : 'Everything is read'}
        </Typography>
        <Button size="small" onClick={readAll} disabled={!unread}>Mark all as read</Button>
      </Box>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      <List disablePadding>
        {rows.map((m) => (
          <ListItemButton key={m.id} onClick={() => read(m)} divider
                          sx={{ display: 'block', borderLeft: '4px solid', borderLeftColor: m.readAt ? 'transparent' : 'primary.main', py: 1 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <Typography variant="body2" fontWeight={m.readAt ? 500 : 700} sx={{ flex: 1 }}>{title(m)}</Typography>
              {!m.readAt && <Chip label="New" size="small" color="primary" sx={{ height: 18, fontSize: 10 }} />}
            </Box>
            {m.body && <Typography variant="caption" color="text.secondary" component="div">{m.body}</Typography>}
            <Typography variant="caption" color="text.disabled">{formatDateTime(m.createdAt)}</Typography>
          </ListItemButton>
        ))}
      </List>
      {!loading && !error && rows.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 5 }}>No messages yet.</Typography>
      )}
      {loading && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={24} /></Box>}
      {more && !loading && <Button fullWidth size="small" onClick={() => load(next)}>Show older messages</Button>}
    </Box>
  );
};

export default MessageHistory;
