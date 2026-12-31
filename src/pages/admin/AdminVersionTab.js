import React, { useEffect, useState } from 'react';
import { Box, Paper, Typography, Grid, Chip, Button, Alert } from '@mui/material';
import {
  Info as InfoIcon,
  Code as CodeIcon,
  Storage as StorageIcon,
  CheckCircle as CheckIcon,
  Cloud as CloudIcon,
} from '@mui/icons-material';
import { getHealthApi } from '../../api/healthApi';
import { useAuth } from '../../store/AuthContext';
import { ALL_PRODUCTS, PRODUCTS } from '../../utils/products';

/*
 * AdminVersionTab — single-pane "About this install".
 *
 * Testers and auditors have asked repeatedly which build they are
 * looking at ("is the fix actually deployed yet?"). This tab shows the
 * frontend build version, backend commit + schema version, the backend
 * URL and build time, and the deployment mode. Everything comes from
 * either React build-time env vars or the backend's health / actuator
 * endpoint — no secrets, no per-tenant data.
 */

const Row = ({ icon, label, value, chip }) => (
  <Grid item xs={12} sm={6} md={4}>
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5, color: 'text.secondary' }}>
        {icon}
        <Typography variant="caption" sx={{ ml: 1, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</Typography>
      </Box>
      <Typography variant="body1" sx={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 13 }}>
        {value || '—'}
      </Typography>
      {chip && <Chip size="small" label={chip} sx={{ mt: 1 }} />}
    </Paper>
  </Grid>
);

const AdminVersionTab = () => {
  const { appName, hasProduct, isSuperAdmin } = useAuth();
  const [backend, setBackend] = useState(null);
  const [error, setError]     = useState(null);
  const [loading, setLoading] = useState(false);

  // Build-time values, baked into the bundle at build. These never
  // change at runtime — if you flip them, the user must hard-reload.
  const uiVersion = process.env.REACT_APP_VERSION   || 'dev';
  const uiCommit  = process.env.REACT_APP_GIT_SHA   || 'local';
  const uiBuilt   = process.env.REACT_APP_BUILD_TIME || '—';
  const apiBase   = process.env.REACT_APP_API_BASE_URL || '(same origin)';
  const mode      = process.env.REACT_APP_DEPLOY_MODE || 'cloud'; // 'cloud' | 'on-prem'

  const fetchBackend = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await getHealthApi();
      setBackend(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'The server can’t be reached.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBackend(); }, []);

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h6" fontWeight={600} sx={{ mb: 0.5 }}>About this install</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        The products and version of this installation. Tell BaserasTech these numbers when you report a problem.
      </Typography>

      <Typography variant="overline" color="text.secondary">Products</Typography>
      <Grid container spacing={2} sx={{ mt: 0.5, mb: 1 }}>
        {ALL_PRODUCTS.map((p) => (
          <Grid item xs={12} sm={4} key={p}>
            <Paper variant="outlined" sx={{ p: 2, height: '100%', bgcolor: hasProduct(p) ? undefined : 'action.hover' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <Typography variant="body1" fontWeight={700} sx={{ flex: 1 }}>{PRODUCTS[p].label} ({p})</Typography>
                <Chip size="small" color={hasProduct(p) ? 'success' : 'default'} variant="outlined" label={hasProduct(p) ? 'Included' : 'Not included'} />
              </Box>
              <Typography variant="body2" color="text.secondary">{PRODUCTS[p].about}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 3 }}>
        Products are switched on by BaserasTech. The dashboard, reports, audit trail, notifications and administration are always included.
      </Typography>

      <Typography variant="overline" color="text.secondary">Screens</Typography>
      <Grid container spacing={2} sx={{ mt: 0.5, mb: 3 }}>
        <Row icon={<InfoIcon fontSize="small" />}    label="Application"  value={appName}  chip={mode === 'on-prem' ? 'Own server' : 'Hosted'} />
        <Row icon={<CodeIcon fontSize="small" />}    label="Version"   value={uiVersion} />
        {isSuperAdmin && <Row icon={<CodeIcon fontSize="small" />} label="Commit" value={uiCommit.slice(0, 12)} />}
        <Row icon={<InfoIcon fontSize="small" />}    label="Made on"  value={uiBuilt} />
        {isSuperAdmin && <Row icon={<CloudIcon fontSize="small" />} label="Server address" value={apiBase} />}
      </Grid>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Typography variant="overline" color="text.secondary">Server</Typography>
        <Button size="small" onClick={fetchBackend} disabled={loading}>Refresh</Button>
      </Box>

      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2}>
        <Row icon={<CheckIcon fontSize="small" />}   label="Status"
             value={backend?.status === 'UP' ? 'Running' : loading ? 'Checking…' : 'No answer'}
             chip={backend?.status === 'UP' ? 'Healthy' : null} />
        <Row icon={<CodeIcon fontSize="small" />}    label="Version"  value={backend?.version} />
        {isSuperAdmin && <Row icon={<CodeIcon fontSize="small" />} label="Commit" value={backend?.commit ? backend.commit.slice(0, 12) : null} />}
        <Row icon={<InfoIcon fontSize="small" />}    label="Made on" value={backend?.buildTime} />
        <Row icon={<StorageIcon fontSize="small" />} label="Database version" value={backend?.schemaVersion} />
        {isSuperAdmin && <Row icon={<StorageIcon fontSize="small" />} label="Database" value={backend?.database} />}
      </Grid>
    </Box>
  );
};

export default AdminVersionTab;
