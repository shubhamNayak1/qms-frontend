import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { getAllRolesFlatApi } from '../../api/roleApi';
import { getAllPermissionsFlatApi } from '../../api/permissionApi';
import RolePermissionMatrix from './RolePermissionMatrix';

/** The role and permission table of Admin > Permissions, opened from the Roles page. */
const AdminRoleMatrixDialog = ({ open, onClose }) => {
  const [data, setData]   = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [r, p] = await Promise.all([getAllRolesFlatApi(), getAllPermissionsFlatApi()]);
      setData({ roles: r.data?.data || [], perms: p.data?.data || [] });
    } catch (e) {
      setError(e.response?.data?.message || 'The permissions could not be loaded.');
    }
  }, []);
  useEffect(() => { if (open) load(); }, [open, load]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>Permissions of each role</DialogTitle>
      <DialogContent sx={{ '&&': { pt: 1 } }}>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        {data ? <RolePermissionMatrix roles={data.roles} perms={data.perms} onSaved={load} />
              : !error && <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress size={28} /></Box>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
};

export default AdminRoleMatrixDialog;
