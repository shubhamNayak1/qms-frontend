import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, TextField, MenuItem, Button, Alert, Typography,
} from '@mui/material';
import { Save as SaveIcon, LocationCity as SiteIcon, HowToReg as HeadIcon } from '@mui/icons-material';
import PageHeader from '../../components/PageHeader';
import { SettingsSection, SettingRow } from '../../components/SettingsSection';
import { SettingsSkeleton } from '../../components/ui';
import ErrorAlert from '../../components/ErrorAlert';
import { getSiteApi, updateSiteApi } from '../../api/orgApi';
import { getAllUsersApi } from '../../api/userApi';
import { ROUTES } from '../../utils/constants';
import useESignGuard from '../../hooks/useESignGuard';

const SiteProfilePage = () => {
  const esign = useESignGuard();
  const [site, setSite]     = useState(null);
  const [users, setUsers]   = useState([]);
  const [form, setForm]     = useState(null);
  const [loading, setLoad]  = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);
  const [success, setOk]    = useState(false);

  const fetch = useCallback(async () => {
    setLoad(true); setError(null);
    try {
      const { data } = await getSiteApi();
      const s = data?.data || null;
      setSite(s);
      if (s) setForm({
        name: s.name || '',
        code: s.code || '',
        address: s.address || '',
        headUserId: s.headUserId || '',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load site profile.');
    } finally {
      setLoad(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const saved = site ? {
    name: site.name || '', code: site.code || '', address: site.address || '', headUserId: site.headUserId || '',
  } : null;
  const dirty = !!(form && saved) && Object.keys(saved).some((k) => String(form[k] ?? '') !== String(saved[k] ?? ''));
  const set = (k) => (e) => { setOk(false); setForm({ ...form, [k]: k === 'code' ? e.target.value.toUpperCase() : e.target.value }); };

  useEffect(() => {
    getAllUsersApi()
      .then(setUsers)
      .catch(() => {});
  }, []);

  const handleSave = (e) => {
    e?.preventDefault();
    setError(null); setOk(false);
    esign.request({
      meaning: `Update site profile: ${form?.name || site?.name || ''}`,
      recordRef: site?.id ? `Site #${site.id}` : undefined,
      action: async () => {
        setSaving(true);
        try {
          await updateSiteApi(site.id, {
            ...form,
            headUserId: form.headUserId || null,
          });
          setOk(true);
          fetch();
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to save.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <Box>
      <PageHeader
        title="Site Profile"
        subtitle="Single site configuration. Set the Site Head — the final escalation gate for QMS workflows."
        breadcrumbs={[
          { label: 'Dashboard', href: ROUTES.DASHBOARD },
          { label: 'Organisation', href: ROUTES.ORG_TREE },
          { label: 'Site Profile' },
        ]}
      />

      {error && <ErrorAlert message={error} onRetry={fetch} />}
      {success && <Alert severity="success" sx={{ mb: 2 }}>Site profile updated.</Alert>}

      {(loading || !form) && !error ? (
        <SettingsSkeleton sections={2} rows={2} />
      ) : (
        <Box component="form" onSubmit={handleSave} autoComplete="off">
          <SettingsSection
            icon={<SiteIcon />}
            title="Site details"
            description="How this site is named on records, reports and PDF exports."
          >
            <SettingRow label="Site name" hint="Shown in the header of exported records.">
              <TextField size="small" required fullWidth value={form.name} onChange={set('name')}
                         placeholder="e.g. Baseras Main Plant" inputProps={{ autoComplete: 'off', 'aria-label': 'Site name' }} />
            </SettingRow>
            <SettingRow label="Site code" hint="Optional short code, e.g. SITE-01.">
              <TextField size="small" value={form.code} onChange={set('code')} sx={{ width: { xs: '100%', sm: 220 } }}
                         inputProps={{ autoComplete: 'off', 'aria-label': 'Site code' }} />
            </SettingRow>
            <SettingRow label="Address" hint="Registered address of the site." alignTop>
              <TextField size="small" fullWidth multiline minRows={3} value={form.address} onChange={set('address')}
                         inputProps={{ autoComplete: 'off', 'aria-label': 'Address' }} />
            </SettingRow>
          </SettingsSection>

          <SettingsSection
            icon={<HeadIcon />}
            title="Site head"
            description="The final escalation gate for QMS workflows."
            footer={(
              <>
                {dirty && <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto' }}>You have unsaved changes.</Typography>}
                <Button color="inherit" disabled={!dirty || saving} onClick={() => { setForm(saved); setOk(false); }}>Discard</Button>
                <Button type="submit" variant="contained" startIcon={<SaveIcon />}
                        disabled={saving || !dirty || !form.name}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </>
            )}
          >
            <SettingRow label="Site head" hint="Must approve records waiting at the site-head step (PENDING_SITE_HEAD).">
              <TextField size="small" select fullWidth value={form.headUserId} onChange={set('headUserId')}
                         sx={{ maxWidth: 420 }} inputProps={{ 'aria-label': 'Site head' }}>
                <MenuItem value=""><em>Not set</em></MenuItem>
                {users.map(u => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.fullName || u.username} {u.designation ? `· ${u.designation}` : ''}
                  </MenuItem>
                ))}
              </TextField>
            </SettingRow>
          </SettingsSection>
        </Box>
      )}
      {esign.element}
    </Box>
  );
};

export default SiteProfilePage;
