import React, { useEffect, useState } from 'react';
import {
  Box, Typography, Button, Alert, Chip, Stack, Table, TableHead,
  TableRow, TableCell, TableBody, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, FormControlLabel, Switch,
} from '@mui/material';
import {
  LockReset as PasswordIcon,
  Schedule as TcdIcon,
  Edit as EditIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import PasswordPolicyDialog from '../users/PasswordPolicyDialog';
import { getActivePolicyApi } from '../../api/passwordPolicyApi';
import { SettingsSection, SettingRow, SettingValue } from '../../components/SettingsSection';
import { listTcdPolicyApi, updateTcdPolicyApi } from '../../api/tcdPolicyApi';
import useESignGuard from '../../hooks/useESignGuard';
import { RowsSkeleton } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';

/*
 * AdminPolicyTab — Policy tab for the unified /admin page.
 *
 * Two policy surfaces:
 *   1. Password Policy  → reuses the existing versioned editor dialog.
 *   2. TCD Policy       → inline per-module table of Target Closure Days
 *                          with an edit dialog per row.
 *
 * The TCD rows are seeded by V34 (one row per QMS module: CAPA /
 * DEVIATION / INCIDENT / MARKET_COMPLAINT / CHANGE_CONTROL). Each row
 * is editable here but no module service enforces it yet — Phase 2
 * wires each workflow service to read from this table instead of its
 * hard-coded constant.
 */

const MODULE_LABEL = {
  CAPA:             'CAPA',
  DEVIATION:        'Deviation',
  INCIDENT:         'Incident',
  MARKET_COMPLAINT: 'Market Complaint',
  CHANGE_CONTROL:   'Change Control',
};

const fmtDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Read-only summary of the active password policy, one setting per row. */
const PasswordPolicyRows = ({ p }) => {
  const classes = [
    p.upperCaseMin > 0 && `${p.upperCaseMin} upper-case`,
    p.alphaMin > 0 && `${p.alphaMin} letter`,
    p.numericMin > 0 && `${p.numericMin} number`,
    p.specialCharMin > 0 && `${p.specialCharMin} special`,
  ].filter(Boolean);
  return (
    <>
      <SettingRow label="Length" hint="Minimum and maximum number of characters.">
        <SettingValue>{p.passwordLengthMin}–{p.passwordLengthMax} characters</SettingValue>
      </SettingRow>
      <SettingRow label="Must contain" hint="At least this many of each character type.">
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
          {classes.length ? classes.map((c) => <Chip key={c} label={c} size="small" />) : <SettingValue muted>No requirement</SettingValue>}
          {p.dictionaryCheck && <Chip label="Not a common word" size="small" variant="outlined" />}
        </Stack>
      </SettingRow>
      <SettingRow label="Expiry" hint="Users must change their password after this many days.">
        <SettingValue>{p.validPeriod ? `Every ${plural(p.validPeriod, 'day')}` : 'Never'}
          {p.gracePeriodDays > 0 && ` · ${plural(p.gracePeriodDays, 'day')} grace`}</SettingValue>
      </SettingRow>
      <SettingRow label="Re-use" hint="Recent passwords that cannot be used again.">
        <SettingValue>{p.previousPasswordAttemptTrack ? `Last ${plural(p.previousPasswordAttemptTrack, 'password')} blocked` : 'No restriction'}</SettingValue>
      </SettingRow>
      <SettingRow label="Lockout" hint="Failed sign-ins before the account is locked, and for how long.">
        <SettingValue>After {plural(p.numberOfLoginAttempts, 'failed attempt')} · locked {plural(p.lockoutMinutes, 'minute')}</SettingValue>
      </SettingRow>
      <SettingRow label="In force since" hint="Who set this version.">
        <SettingValue muted>{fmtDate(p.effectiveDate)}{p.createdBy ? ` · by ${p.createdBy}` : ''}
          {p.updatedAt ? ` · updated ${fmtDate(p.updatedAt)}` : ''}</SettingValue>
      </SettingRow>
    </>
  );
};

const TcdEditDialog = ({ open, row, onClose, onSaved }) => {
  const [form, setForm] = useState(row || {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const esign = useESignGuard();

  useEffect(() => { if (row) setForm(row); setError(null); }, [row]);

  // Pharma 21 CFR Part 11: a TCD-policy update is a destructive admin
  // action, so it goes through an e-sign re-prompt before the PUT fires.
  const save = () => {
    setError(null);
    esign.request({
      meaning: `Update TCD policy for ${MODULE_LABEL[row.moduleKey] || row.moduleKey}`,
      recordRef: row.moduleKey,
      action: async () => {
        setSaving(true);
        try {
          const { data } = await updateTcdPolicyApi(row.moduleKey, {
            maxDays:          Number(form.maxDays),
            warningDays:      Number(form.warningDays),
            extensionAllowed: !!form.extensionAllowed,
            maxExtensions:    Number(form.maxExtensions),
          });
          onSaved(data?.data || data);
        } finally {
          setSaving(false);
        }
      },
    });
  };

  if (!row) return null;

  return (
    <Dialog
      open={open}
      onClose={(_e, reason) => {
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') return;
        onClose();
      }}
      disableEscapeKeyDown
      maxWidth="xs" fullWidth
    >
      <DialogTitle>Edit {MODULE_LABEL[row.moduleKey] || row.moduleKey}</DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField label="Max days to closure" type="number" required
                     helperText="Hard cap — days from Initiate to Close."
                     value={form.maxDays ?? ''} onChange={(e) => setForm({ ...form, maxDays: e.target.value })}
                     inputProps={{ min: 1, autoComplete: 'off' }} />
          <TextField label="Warning window (days)" type="number" required
                     helperText="Dashboard flips amber this many days before due date."
                     value={form.warningDays ?? ''} onChange={(e) => setForm({ ...form, warningDays: e.target.value })}
                     inputProps={{ min: 0, autoComplete: 'off' }} />
          <FormControlLabel
            control={<Switch
              checked={!!form.extensionAllowed}
              onChange={(e) => setForm({ ...form, extensionAllowed: e.target.checked })} />}
            label="Target-date extension allowed"
          />
          <TextField label="Max extensions per record" type="number" required
                     disabled={!form.extensionAllowed}
                     helperText="Hard cap on how many extensions one record may use."
                     value={form.maxExtensions ?? ''} onChange={(e) => setForm({ ...form, maxExtensions: e.target.value })}
                     inputProps={{ min: 0, autoComplete: 'off' }} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving || esign.isPending}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || esign.isPending}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
      {esign.element}
    </Dialog>
  );
};

const AdminPolicyTab = () => {
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw]         = useState(null);
  const [pwState, setPwState] = useState('loading'); // loading | ok | none | error

  const fetchPw = async () => {
    setPwState('loading');
    try {
      const { data } = await getActivePolicyApi();
      const p = data?.data || null;
      setPw(p); setPwState(p ? 'ok' : 'none');
    } catch {
      setPwState('error');
    }
  };
  useEffect(() => { fetchPw(); }, []);

  const { hasProduct } = useAuth();
  const closureDays = hasProduct('QMS');   // target closure days belong to quality records
  const [tcdRows, setTcdRows]       = useState([]);
  const [tcdLoading, setTcdLoading] = useState(true);
  const [tcdError, setTcdError]     = useState(null);
  const [editing, setEditing]       = useState(null);

  const fetchTcd = async () => {
    setTcdLoading(true); setTcdError(null);
    try {
      const { data } = await listTcdPolicyApi();
      setTcdRows(data?.data || data || []);
    } catch (err) {
      setTcdError(err.response?.data?.message || 'Failed to load TCD policy.');
    } finally {
      setTcdLoading(false);
    }
  };

  useEffect(() => { if (closureDays) fetchTcd(); }, [closureDays]);

  const onSaved = (updated) => {
    setTcdRows((rs) => rs.map((r) => r.moduleKey === updated.moduleKey ? updated : r));
    setEditing(null);
  };

  return (
    <Box>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h6" fontWeight={700}>Policies</Typography>
        <Typography variant="body2" color="text.secondary">{closureDays ? 'Rules for everyone, enforced across every QMS workflow.' : 'Rules that apply to everyone who signs in.'}</Typography>
      </Box>

      <SettingsSection
        icon={<PasswordIcon />}
        title="Password policy"
        description="Applies to every user at their next password change or sign-in."
        badge={pwState === 'ok' && <Chip label="Active" size="small" color="success" variant="outlined" />}
        action={
          <Button variant="outlined" size="small" startIcon={<EditIcon />} onClick={() => setPwOpen(true)}>
            Edit policy
          </Button>
        }
      >
        {pwState === 'loading' && (
          <Box sx={{ px: 3 }}><RowsSkeleton rows={6} /></Box>
        )}
        {pwState === 'error' && (
          <Box sx={{ p: 2 }}><Alert severity="error" action={<Button size="small" onClick={fetchPw}>Retry</Button>}>
            Failed to load the password policy.</Alert></Box>
        )}
        {pwState === 'none' && (
          <Box sx={{ p: 2 }}><Alert severity="info">No active password policy. Use Edit policy to create one.</Alert></Box>
        )}
        {pwState === 'ok' && <PasswordPolicyRows p={pw} />}
      </SettingsSection>

      {closureDays && <><SettingsSection
        icon={<TcdIcon />}
        title="Target closure days"
        description="Due-date rules for each QMS record type: how long it may stay open, when it turns amber, and how many extensions it may take."
        badge={<Chip label="Active" size="small" color="success" variant="outlined" />}
        action={
          <Tooltip title="Refresh"><IconButton size="small" onClick={fetchTcd} aria-label="Refresh target closure days">
            <RefreshIcon fontSize="small" />
          </IconButton></Tooltip>
        }
      >
        {tcdLoading ? (
          <Box sx={{ px: 3 }}><RowsSkeleton rows={5} /></Box>
        ) : tcdError ? (
          <Box sx={{ p: 2 }}><Alert severity="error">{tcdError}</Alert></Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary',
                                        bgcolor: 'action.hover', fontSize: 11,
                                        textTransform: 'uppercase', letterSpacing: 0.4 } }}>
                <TableCell>Module</TableCell>
                <TableCell align="right">Max days</TableCell>
                <TableCell align="right">Warning (days)</TableCell>
                <TableCell>Extensions</TableCell>
                <TableCell align="right">Max extensions</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {tcdRows.map((r) => (
                <TableRow key={r.moduleKey} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {MODULE_LABEL[r.moduleKey] || r.moduleKey}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Chip label={`${r.maxDays}d`} size="small" />
                  </TableCell>
                  <TableCell align="right">
                    <Chip label={`${r.warningDays}d`} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={r.extensionAllowed ? 'Allowed' : 'Blocked'}
                      size="small"
                      color={r.extensionAllowed ? 'success' : 'default'}
                      variant={r.extensionAllowed ? 'filled' : 'outlined'}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {r.extensionAllowed ? r.maxExtensions : '—'}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => setEditing(r)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {tcdRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                      No TCD rows seeded.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </SettingsSection>

      <Alert severity="info" variant="outlined">
        <Typography variant="body2">
          The maximum days set the target date of a new record. After that many days a record closes only
          with an approved target-date extension. Change Control gets its date from the risk level instead.
          Extensions follow fixed rules: at most three for a Deviation, two for every other type.
        </Typography>
      </Alert></>}

      <PasswordPolicyDialog open={pwOpen} onClose={() => { setPwOpen(false); fetchPw(); }} />
      <TcdEditDialog open={!!editing} row={editing} onClose={() => setEditing(null)} onSaved={onSaved} />
    </Box>
  );
};

export default AdminPolicyTab;
