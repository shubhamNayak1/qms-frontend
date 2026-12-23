import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import { getAllRolesFlatApi } from '../../api/roleApi';
import { getAllPermissionsFlatApi, getUserPositionsApi } from '../../api/permissionApi';
import { getUsersApi } from '../../api/userApi';
import { TableSkeleton } from '../../components/ui';
import RolePermissionMatrix from './RolePermissionMatrix';
import UserPermissionMatrix from './UserPermissionMatrix';

/*
 * Admin > Permissions: give and take away permissions, per role or for one
 * person. Every save asks for the password and is kept in the audit trail.
 */
const AdminPermissionTab = () => {
  const [sub, setSub] = useState('role');
  const [roles, setRoles] = useState([]);
  const [perms, setPerms] = useState([]);
  const [users, setUsers] = useState([]);
  const [positions, setPositions] = useState({});   // userId → [{ position, roleName }]
  const loaded = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Backend caps page size at 100 (see UserController.getUsers @Max(100)).
  // Walk pages until every user is fetched — the Permission matrix needs
  // the full roster.
  const fetchAllUsers = async () => {
    const PAGE = 100;
    const first = await getUsersApi({ page: 0, size: PAGE });
    const body = first.data?.data;
    if (!body) return [];
    const total = body.totalElements ?? body.content?.length ?? 0;
    const all   = [...(body.content || [])];
    const needed = Math.ceil(total / PAGE);
    for (let i = 1; i < needed; i++) {
      const next = await getUsersApi({ page: i, size: PAGE });
      all.push(...(next.data?.data?.content || []));
    }
    return all;
  };

  const fetchAll = async () => {
    // After a save the table stays on screen, so filters and scroll position are kept.
    setLoading(!loaded.current); setError(null);
    try {
      const [r, p, u, pos] = await Promise.all([
        getAllRolesFlatApi(),
        getAllPermissionsFlatApi(),
        fetchAllUsers(),
        getUserPositionsApi(),
      ]);
      setRoles(r.data?.data || []);
      setPerms(p.data?.data || []);
      setUsers(u);
      setPositions(pos.data?.data || {});
      loaded.current = true;
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load matrix data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>Permissions</Typography>
          <Typography variant="body2" color="text.secondary">
            Give permissions to a role, or give and block single permissions for one user.
          </Typography>
        </Box>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetchAll}><RefreshIcon fontSize="small" /></IconButton></Tooltip>
      </Stack>

      <Tabs value={sub} onChange={(_e, v) => setSub(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="role" label="By role" />
        <Tab value="user" label="By user" />
      </Tabs>

      {loading ? (
        <TableSkeleton rows={10} cols={8} />
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : sub === 'role' ? (
        <RolePermissionMatrix roles={roles} perms={perms} onSaved={fetchAll} />
      ) : (
        <UserPermissionMatrix roles={roles} perms={perms} allUsers={users} positions={positions} />
      )}
    </Box>
  );
};

export default AdminPermissionTab;
