import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Switch, Typography } from '@mui/material';
import { SupportAgent as SupportIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { SettingRow, SettingsSection } from '../../components/SettingsSection';
import { RowsSkeleton } from '../../components/ui';
import { useAuth } from '../../store/AuthContext';
import { ROUTES } from '../../utils/constants';
import { formatDateTime } from '../../utils/helpers';
import { disableVendorAccessApi, enableVendorAccessApi, getVendorAccessApi } from '../../api/vendorAccessApi';

/** Lets the customer's administrator decide when BaserasTech may sign in, and see what BaserasTech did. */
const AdminSupportTab = () => {
  const { user, isSuperAdmin, canAccessModule } = useAuth();   // the support account itself can look, not switch
  const navigate = useNavigate();
  const [access, setAccess] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getVendorAccessApi()
    .then(({ data }) => setAccess(data?.data))
    .catch((err) => setError(err.response?.data?.message || 'Could not load the support access.')), []);
  useEffect(() => { load(); }, [load]);

  const change = async (on) => {
    const warning = user?.testedBy
      ? `You are testing with the account ${user.testedBy}. If you switch it off, your own test ends at once and you can't sign in again. Only the administrator can switch it on again, with their own sign-in. Switch it off?`
      : 'Switch off BaserasTech support access? Anyone signed in with it is stopped at once. You can switch it on again at any time.';
    if (!on && !window.confirm(warning)) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await (on ? enableVendorAccessApi() : disableVendorAccessApi());
      await load();
      setNotice(on ? 'BaserasTech can sign in now.' : 'BaserasTech can no longer sign in.');
    } catch (err) { setError(err.response?.data?.message || 'This was not saved.'); } finally { setBusy(false); }
  };

  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice}</Alert>}
      <SettingsSection icon={<SupportIcon />} title="BaserasTech support access"
                       description="BaserasTech uses this account to set up and support your system. It can't approve or sign quality records."
                       badge={access && <Chip size="small" variant="outlined" color={access.enabled ? 'success' : 'default'} label={access.enabled ? 'On' : 'Off'} />}>
        {!access && !error && <Box sx={{ px: 3 }}><RowsSkeleton rows={3} /></Box>}
        {access && (<>
          <SettingRow label="Let BaserasTech sign in" hint={isSuperAdmin ? 'Only your customer\u2019s administrator can change this.' : 'Switch it on when you need help, and off again afterwards.'}>
            <FormControlLabel sx={{ m: 0 }} label={access.enabled ? 'Allowed' : 'Not allowed'}
                              control={<Switch checked={access.enabled} disabled={busy || isSuperAdmin} onChange={(e) => change(e.target.checked)}
                                               inputProps={{ 'aria-label': 'Let BaserasTech sign in' }} />} />
          </SettingRow>
          <SettingRow label="Last sign-in">
            <Typography variant="body2">{access.lastLoginAt ? formatDateTime(access.lastLoginAt) : 'Never'}</Typography>
          </SettingRow>
          {canAccessModule('AUDIT') && (
            <SettingRow label="What BaserasTech did" hint="Everything done with this account is in the audit trail, marked as BaserasTech support.">
              <Button size="small" variant="outlined" onClick={() => navigate(`${ROUTES.AUDIT}?view=trail&by=support`)}>Show in the audit trail</Button>
            </SettingRow>
          )}
        </>)}
      </SettingsSection>
    </Box>
  );
};

export default AdminSupportTab;
