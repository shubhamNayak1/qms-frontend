import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Stack, Typography, Button, Chip, IconButton, Tooltip, MenuItem,
  TextField, Table, TableHead, TableRow, TableCell, TableBody,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, FormControlLabel, Switch,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  AddCircleOutline as AddIcon,
  Edit as EditIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  NetworkCheck as PingIcon,
  CheckCircle as OkIcon,
  Cancel as FailIcon,
  Search as LookupIcon,
} from '@mui/icons-material';
import {
  listErpConnectorsApi, saveErpConnectorApi,
  pingErpConnectorApi, fetchErpMaterialApi, fetchErpBatchApi,
} from '../../api/erpConnectorApi';
import { SkeletonTableRows } from '../../components/ui';

/**
 * Phase 4 Stage 9H — Admin ERP connectors tab.
 *
 * SUPER_ADMIN gated on the server. Rows represent connected
 * external systems; the credentialRef column stores the NAME of an
 * env var on the server side — the secret itself never reaches
 * this UI.
 *
 * Operators:
 *   1. Add a connector with the correct baseUrl + credentialRef
 *      name (e.g. SAP_PROD_TOKEN).
 *   2. Set the matching secret in Render → Environment.
 *   3. Click "Ping" here to confirm the token is present and the
 *      ERP is reachable. The result stamps lastPingAt/Ok/Message
 *      on the row.
 *   4. Once green, flip "Enabled" on so QMS code may call through.
 *
 * Material + Batch lookup are inline, best-effort — a quick way to
 * confirm the adapter returns sensible fields before wiring into a
 * record form.
 */

const KINDS = ['SAP', 'ORACLE', 'OTHER'];
const AUTHS = ['NONE', 'BEARER', 'BASIC', 'API_KEY', 'OAUTH2_CC'];

const emptyForm = () => ({
  id: null, code: '', name: '', kind: 'SAP', baseUrl: '',
  authMethod: 'BEARER', credentialRef: '', tenant: '',
  optionsJson: '', enabled: false,
});

const AdminErpTab = () => {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [dialog, setDialog]   = useState(null);
  const [saving, setSaving]   = useState(false);
  const [saveErr, setSaveErr] = useState(null);
  const [pingingId, setPingingId] = useState(null);

  // Material / batch inline lookup
  const [lookup, setLookup] = useState(null);  // { connector, kind:'material'|'batch' }
  const [lookupVal, setLookupVal] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await listErpConnectorsApi();
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load connectors.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => a.kind.localeCompare(b.kind) || a.code.localeCompare(b.code)),
    [rows],
  );

  const openAdd  = () => { setSaveErr(null); setDialog(emptyForm()); };
  const openEdit = (r) => { setSaveErr(null); setDialog({ ...r }); };

  const submit = async () => {
    if (!dialog) return;
    if (!dialog.code?.trim())   { setSaveErr('Code is required.'); return; }
    if (!dialog.baseUrl?.trim()) { setSaveErr('Base URL is required.'); return; }
    setSaving(true); setSaveErr(null);
    try {
      await saveErpConnectorApi({
        ...dialog,
        code: dialog.code.trim().toUpperCase(),
      });
      setDialog(null);
      await refresh();
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Save failed.');
    } finally { setSaving(false); }
  };

  // Connectors are never deleted: they are switched off and can be switched back on.
  const onToggle = async (r) => {
    const turnOff = !!r.enabled;
    if (turnOff && !window.confirm(`Disable connector "${r.code}"? No calls will be made through it until it is enabled again.`)) return;
    try {
      await saveErpConnectorApi({ ...r, enabled: !turnOff });
      await refresh();
    } catch (err) { setError(err.response?.data?.message || (turnOff ? 'Disable failed.' : 'Enable failed.')); }
  };

  const onPing = async (r) => {
    setPingingId(r.id);
    try {
      const { data } = await pingErpConnectorApi(r.id);
      setRows((prev) => prev.map((x) => x.id === r.id ? (data?.data || x) : x));
    } catch (err) {
      setError(err.response?.data?.message || 'Ping failed.');
    } finally { setPingingId(null); }
  };

  const doLookup = async () => {
    if (!lookup || !lookupVal.trim()) return;
    setLookupBusy(true); setLookupResult(null);
    try {
      const api = lookup.kind === 'material' ? fetchErpMaterialApi : fetchErpBatchApi;
      const { data } = await api(lookup.connector.id, lookupVal.trim());
      // Server wraps as Optional — unwrap for display
      const payload = data?.data;
      setLookupResult(payload ?? { __notFound: true });
    } catch (err) {
      setLookupResult({ __error: err.response?.data?.message || err.message });
    } finally { setLookupBusy(false); }
  };

  return (
    <Box>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700}>ERP Connectors</Typography>
        <Chip label="SUPER_ADMIN" size="small" variant="outlined" color="primary" />
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Refresh"><IconButton onClick={refresh}><RefreshIcon /></IconButton></Tooltip>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add connector</Button>
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Credentials never land in this database.</strong> This table stores only a
        <code> credentialRef </code>— the NAME of an environment variable. Set the actual secret
        value in Render → Environment. Rotate it there; the connector row stays unchanged.
      </Alert>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Code</TableCell>
              <TableCell>Kind</TableCell>
              <TableCell>Base URL</TableCell>
              <TableCell>Auth</TableCell>
              <TableCell>Credential ref</TableCell>
              <TableCell>Enabled</TableCell>
              <TableCell>Last ping</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && <SkeletonTableRows rows={5} cols={8} />}
            {!loading && sorted.length === 0 && (
              <TableRow><TableCell colSpan={8} align="center">
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  No ERP connectors yet. Click "Add connector" to register one.
                </Typography>
              </TableCell></TableRow>
            )}
            {sorted.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><strong>{r.code}</strong><br />
                  <Typography variant="caption" color="text.secondary">{r.name}</Typography>
                </TableCell>
                <TableCell><Chip size="small" label={r.kind} /></TableCell>
                <TableCell sx={{ maxWidth: 300 }}>
                  <Typography variant="body2" sx={{
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }} title={r.baseUrl}>{r.baseUrl}</Typography>
                </TableCell>
                <TableCell>{r.authMethod}</TableCell>
                <TableCell>{r.credentialRef ? <code>{r.credentialRef}</code> : <em>—</em>}</TableCell>
                <TableCell>
                  {r.enabled
                    ? <Chip size="small" color="success" label="live" />
                    : <Chip size="small" variant="outlined" label="disabled" />}
                </TableCell>
                <TableCell>
                  {r.lastPingAt
                    ? (r.lastPingOk
                        ? <Chip icon={<OkIcon />} size="small" color="success"
                                label={new Date(r.lastPingAt).toLocaleString()}
                                title={r.lastPingMessage || ''} />
                        : <Chip icon={<FailIcon />} size="small" color="error"
                                label={r.lastPingMessage?.slice(0, 40) || 'fail'}
                                title={r.lastPingMessage || ''} />)
                    : <Typography variant="caption" color="text.secondary">never</Typography>}
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="Ping">
                    <span>
                      <IconButton size="small" onClick={() => onPing(r)} disabled={pingingId === r.id}>
                        <PingIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Lookup material / batch">
                    <span>
                      <IconButton size="small"
                                  disabled={!r.enabled}
                                  onClick={() => {
                                    setLookupVal(''); setLookupResult(null);
                                    setLookup({ connector: r, kind: 'material' });
                                  }}>
                        <LookupIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => openEdit(r)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={r.enabled ? 'Disable' : 'Enable'}>
                    <IconButton size="small" color={r.enabled ? 'error' : 'success'} onClick={() => onToggle(r)}
                                aria-label={`${r.enabled ? 'Disable' : 'Enable'} ${r.code}`}>
                      {r.enabled ? <DisableIcon fontSize="small" /> : <EnableIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* Add / Edit dialog */}
      <Dialog open={!!dialog} onClose={() => !saving && setDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{dialog?.id ? `Edit ${dialog.code}` : 'Add ERP connector'}</DialogTitle>
        <DialogContent>
          {dialog && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Code" fullWidth required
                  value={dialog.code}
                  onChange={(e) => setDialog({ ...dialog, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
                  disabled={!!dialog.id}
                  helperText={dialog.id ? 'Cannot be renamed' : 'UPPER_SNAKE — e.g. SAP_PROD'}
                />
                <TextField
                  select label="Kind" fullWidth required
                  value={dialog.kind}
                  onChange={(e) => setDialog({ ...dialog, kind: e.target.value })}
                >
                  {KINDS.map((k) => <MenuItem key={k} value={k}>{k}</MenuItem>)}
                </TextField>
              </Stack>
              <TextField
                label="Display name" fullWidth
                value={dialog.name}
                onChange={(e) => setDialog({ ...dialog, name: e.target.value })}
              />
              <TextField
                label="Base URL" fullWidth required
                value={dialog.baseUrl}
                onChange={(e) => setDialog({ ...dialog, baseUrl: e.target.value })}
                placeholder="https://sap-prod.example.com"
                helperText="Scheme + host only. Adapter appends the vendor-specific resource path."
              />
              <Stack direction="row" spacing={2}>
                <TextField
                  select label="Auth method" fullWidth
                  value={dialog.authMethod}
                  onChange={(e) => setDialog({ ...dialog, authMethod: e.target.value })}
                >
                  {AUTHS.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
                </TextField>
                <TextField
                  label="Credential ref" fullWidth
                  value={dialog.credentialRef || ''}
                  onChange={(e) => setDialog({ ...dialog, credentialRef: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
                  placeholder="SAP_PROD_TOKEN"
                  helperText="NAME of the env var; set its value in Render."
                />
              </Stack>
              <TextField
                label="Tenant / client (optional)" fullWidth
                value={dialog.tenant || ''}
                onChange={(e) => setDialog({ ...dialog, tenant: e.target.value })}
                placeholder="SAP client 100, Oracle schema, …"
              />
              <TextField
                label="Options (JSON, optional)" fullWidth multiline minRows={2}
                value={dialog.optionsJson || ''}
                onChange={(e) => setDialog({ ...dialog, optionsJson: e.target.value })}
                placeholder='{"materialPath": "/api/custom/materials/{code}"}'
              />
              <FormControlLabel
                control={<Switch checked={!!dialog.enabled}
                  onChange={(e) => setDialog({ ...dialog, enabled: e.target.checked })} />}
                label="Enabled"
              />
              {saveErr && <Alert severity="error">{saveErr}</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Lookup dialog */}
      <Dialog open={!!lookup} onClose={() => !lookupBusy && setLookup(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Lookup via {lookup?.connector?.code}
        </DialogTitle>
        <DialogContent>
          {lookup && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                select label="Kind" fullWidth
                value={lookup.kind}
                onChange={(e) => { setLookup({ ...lookup, kind: e.target.value }); setLookupResult(null); }}
              >
                <MenuItem value="material">Material / item</MenuItem>
                <MenuItem value="batch">Batch / lot</MenuItem>
              </TextField>
              <TextField
                label={lookup.kind === 'material' ? 'Material code' : 'Batch / lot id'}
                fullWidth autoFocus
                value={lookupVal}
                onChange={(e) => setLookupVal(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') doLookup(); }}
              />
              {lookupBusy && <Alert severity="info">Querying…</Alert>}
              {lookupResult?.__notFound && <Alert severity="warning">Not found.</Alert>}
              {lookupResult?.__error && <Alert severity="error">{lookupResult.__error}</Alert>}
              {lookupResult && !lookupResult.__notFound && !lookupResult.__error && (
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}>
                    {JSON.stringify(lookupResult, null, 2)}
                  </pre>
                </Paper>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setLookup(null)} disabled={lookupBusy}>Close</Button>
          <Button variant="contained" onClick={doLookup} disabled={!lookupVal.trim() || lookupBusy}>
            Lookup
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminErpTab;
