import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, CircularProgress, Typography } from '@mui/material';
import { CheckCircle as GoodIcon, Cancel as BadIcon } from '@mui/icons-material';
import { checkCopyApi } from '../../api/dmsApi';
import { StatusChip, fmtDocDate } from './DmsViews';

const RESULT = {
  CURRENT:       { good: true,  title: 'This is the current version', text: () => 'You can work with it.' },
  OLD:           { good: false, title: 'Do not use this version', text: (r) => (r.currentVersion ? `Version ${r.currentVersion} is the current one.` : 'This document is no longer in use.') },
  NOT_EFFECTIVE: { good: false, title: 'Not effective', text: (r) => `This version is not approved for use.${r.currentVersion ? ` Version ${r.currentVersion} is the current one.` : ''}` },
  COPY_RECALLED: { good: false, title: 'Do not use this copy', text: () => 'It was recalled. Give it back to document control.' },
  COPY_CLOSED:   { good: false, title: 'Do not use this copy', text: () => 'The register says it is no longer in use. Give it back to document control.' },
};

/** Opened by scanning the QR code on a copy. */
const DocumentCheckPage = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [r, setR] = useState(null);
  const [error, setError] = useState(null);
  const query = params.toString();
  useEffect(() => {
    setR(null); setError(null);
    checkCopyApi(Object.fromEntries(new URLSearchParams(query))).then(({ data }) => setR(data.data))
      .catch((err) => setError(err.response?.data?.message || 'This code could not be checked.'));
  }, [query]);

  if (error) return <Alert severity="error" sx={{ maxWidth: 480, mx: 'auto', mt: 4 }}>{error}</Alert>;
  if (!r) return <Box sx={{ textAlign: 'center', mt: 8 }}><CircularProgress /></Box>;
  const m = RESULT[r.result];
  const Icon = m.good ? GoodIcon : BadIcon;
  const facts = [
    ['Document', r.docNumber], ['Version', `v${r.version}`], ['Status', <StatusChip key="s" status={r.status} />],
    ['Effective since', r.effectiveDate && fmtDocDate(r.effectiveDate)],
    ['Copy', r.copyNumber && `${r.copyNumber} (${r.copyType})`], ['Copy status', r.copyStatus], ['Belongs to', r.place],
    ['Valid until', r.expiresOn && fmtDocDate(r.expiresOn)],
  ].filter(([, v]) => v);
  return (
    <Card sx={{ maxWidth: 480, mx: 'auto', mt: { xs: 1, sm: 4 }, overflow: 'hidden' }}>
      <Box sx={{ p: 3, textAlign: 'center', color: '#fff', bgcolor: m.good ? '#065F46' : '#991B1B' }}>
        <Icon sx={{ fontSize: 56 }} />
        <Typography variant="h5" fontWeight={800}>{m.title}</Typography>
        <Typography>{m.text(r)}</Typography>
      </Box>
      <Box sx={{ p: 3 }}>
        {r.title && <Typography variant="h6" fontWeight={700} sx={{ mb: 1.5 }}>{r.title}</Typography>}
        {facts.map(([k, v]) => (
          <Box key={k} sx={{ display: 'flex', gap: 2, py: 0.75, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 120 }}>{k}</Typography>
            <Typography variant="body2" component="div" sx={{ wordBreak: 'break-word' }}>{v}</Typography>
          </Box>
        ))}
        {r.currentId && <Button fullWidth variant="contained" sx={{ mt: 2.5 }} onClick={() => navigate(`/dms?doc=${r.currentId}`)}>Open the current version</Button>}
      </Box>
    </Card>
  );
};

export default DocumentCheckPage;
