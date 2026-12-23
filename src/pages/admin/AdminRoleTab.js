import React, { useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Chip, Alert, Button, Stack,
  Table, TableHead, TableRow, TableCell, TableBody, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, IconButton,
  FormControlLabel, Checkbox, Divider,
} from '@mui/material';
import {
  Verified as SystemIcon,
  AddCircleOutline as AddIcon,
  Edit as EditIcon,
  Block as DisableIcon,
  CheckCircleOutline as EnableIcon,
  Refresh as RefreshIcon,
  GridOn as MatrixIcon,
  ContentCopy as CloneIcon,
} from '@mui/icons-material';
import AdminRoleMatrixDialog from './AdminRoleMatrixDialog';
import {
  getAllRolesFlatApi, createRoleApi, updateRoleApi,
  disableRoleApi, enableRoleApi, assignPermissionsApi, cloneRoleApi,
} from '../../api/roleApi';
import { getAllPermissionsFlatApi } from '../../api/permissionApi';
import { groupPermissions } from './permissionGroups';
import useESignGuard from '../../hooks/useESignGuard';
import { TableSkeleton } from '../../components/ui';

/*
 * AdminRoleTab — Phase 2 (live).
 *
 * Lists every role with permission + user counts. Create / Edit /
 * Disable all work now that the backend accepts hasAuthority()-based
 * authorization (Phase 2 refactor). Each destructive action is wrapped
 * in useESignGuard.
 */

const RoleEditor = ({ open, role, allPermissions, onClose, onSaved }) => {
  const [form, setForm] = useState({ name: '', displayName: '', description: '', permissionIds: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const esign = useESignGuard();

  useEffect(() => {
    if (!open) return;
    if (role) {
      setForm({
        name: role.name || '',
        displayName: role.displayName || '',
        description: role.description || '',
        permissionIds: (role.permissions || []).map((p) => p.id),
      });
    } else {
      setForm({ name: '', displayName: '', description: '', permissionIds: [] });
    }
    setError(null);
  }, [role, open]);

  const [search, setSearch] = useState('');
  useEffect(() => { setSearch(''); }, [open]);
  const groups = useMemo(() => groupPermissions(allPermissions, { search }), [allPermissions, search]);

  const setMany = (perms, on) => setForm((f) => {
    const ids = new Set(f.permissionIds);
    perms.forEach((p) => (on ? ids.add(p.id) : ids.delete(p.id)));
    return { ...f, permissionIds: [...ids] };
  });

  const togglePerm = (id) => setForm((f) => ({
    ...f,
    permissionIds: f.permissionIds.includes(id)
      ? f.permissionIds.filter(x => x !== id)
      : [...f.permissionIds, id],
  }));

  const save = () => {
    setError(null);
    const isCreate = !role;
    esign.request({
      meaning: isCreate ? `Create role: ${form.name}` : `Update role: ${role.name}`,
      recordRef: isCreate ? undefined : `Role #${role.id}`,
      action: async () => {
        setSaving(true);
        try {
          if (isCreate) {
            await createRoleApi({
              name: form.name,
              displayName: form.displayName,
              description: form.description || null,
              permissionIds: form.permissionIds,
            });
          } else {
            await updateRoleApi(role.id, {
              displayName: form.displayName,
              description: form.description || null,
            });
            await assignPermissionsApi(role.id, form.permissionIds);
          }
          onSaved();
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to save role.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const isCreate = !role;
  return (
    <Dialog
      open={open}
      onClose={(_e, reason) => { if (reason === 'backdropClick' || reason === 'escapeKeyDown') return; onClose(); }}
      disableEscapeKeyDown
      maxWidth="md" fullWidth
    >
      <DialogTitle>{isCreate ? 'Create role' : `Edit ${role?.displayName || role?.name}`}</DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2}>
          <TextField label="Name (UPPER_SNAKE_CASE)"
                     required disabled={!isCreate || role?.isSystemRole}
                     helperText={isCreate ? 'Immutable once created.' : 'System role name is locked.'}
                     value={form.name}
                     onChange={(e) => setForm({ ...form, name: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
                     inputProps={{ autoComplete: 'off' }} />
          <TextField label="Display name" required
                     value={form.displayName}
                     onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                     inputProps={{ autoComplete: 'off' }} />
          <TextField label="Description" multiline rows={2}
                     value={form.description}
                     onChange={(e) => setForm({ ...form, description: e.target.value })}
                     inputProps={{ autoComplete: 'off' }} />
        </Stack>

        <Divider sx={{ my: 2 }}>Permissions</Divider>
        <TextField size="small" fullWidth placeholder="Search permission" value={search} sx={{ mb: 2 }}
                   onChange={(e) => setSearch(e.target.value)}
                   inputProps={{ 'aria-label': 'Search permission', autoComplete: 'off' }} />
        {groups.map(({ module, label, perms }) => {
          const on = perms.filter((p) => form.permissionIds.includes(p.id)).length;
          return (
            <Box key={module} sx={{ mb: 2 }}>
              <FormControlLabel
                control={<Checkbox size="small" checked={on === perms.length} indeterminate={on > 0 && on < perms.length}
                                   onChange={() => setMany(perms, on < perms.length)} />}
                label={<Typography variant="body2" fontWeight={700}>{label} ({on} of {perms.length})</Typography>}
              />
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, columnGap: 2, pl: 3 }}>
                {perms.map((p) => (
                  <FormControlLabel
                    key={p.id} title={`${p.name}${p.description ? ` · ${p.description}` : ''}`}
                    control={<Checkbox size="small" checked={form.permissionIds.includes(p.id)}
                                       onChange={() => togglePerm(p.id)} />}
                    label={<Typography variant="body2">{p.displayName || p.name}</Typography>}
                  />
                ))}
              </Box>
            </Box>
          );
        })}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving || esign.isPending}>Cancel</Button>
        <Button variant="contained" onClick={save}
                disabled={saving || esign.isPending || !form.name || !form.displayName}>
          {saving ? 'Saving…' : (isCreate ? 'Create' : 'Save')}
        </Button>
      </DialogActions>
      {esign.element}
    </Dialog>
  );
};

const AdminRoleTab = () => {
  const [roles, setRoles]           = useState([]);
  const [allPerms, setAllPerms]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [editing, setEditing]       = useState(null); // null | {} create | role edit
  const [matrixOpen, setMatrixOpen] = useState(false);
  // Phase 4 Stage 9A — clone dialog
  const [cloneTarget, setCloneTarget] = useState(null);
  const [cloneName, setCloneName]     = useState('');
  const [cloneDisplay, setCloneDisplay] = useState('');
  const [cloneSaving, setCloneSaving] = useState(false);
  const [cloneError, setCloneError]   = useState(null);
  const esign = useESignGuard();

  const fetchAll = async () => {
    setLoading(true); setError(null);
    try {
      const [r, p] = await Promise.all([getAllRolesFlatApi(true), getAllPermissionsFlatApi()]);
      setRoles(r.data?.data || []);
      setAllPerms(p.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load roles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  // Roles are never deleted: they are disabled (hidden from role pickers) and can be enabled again.
  const handleToggle = (role) => {
    const turnOff = !role.disabled;
    if (turnOff && !window.confirm(`Disable role ${role.name}? It can no longer be given to users. You can enable it again later.`)) return;
    esign.request({
      meaning: `${turnOff ? 'Disable' : 'Enable'} role: ${role.name}`,
      recordRef: `Role #${role.id}`,
      action: async () => {
        try {
          await (turnOff ? disableRoleApi(role.id) : enableRoleApi(role.id));
          fetchAll();
        } catch (err) {
          setError(err.response?.data?.message || (turnOff ? 'Failed to disable role.' : 'Failed to enable role.'));
          throw err;
        }
      },
    });
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>Roles</Typography>
          <Typography variant="body2" color="text.secondary">
            Create / edit / disable roles and bulk-assign permissions.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Refresh"><IconButton size="small" onClick={fetchAll}><RefreshIcon fontSize="small" /></IconButton></Tooltip>
          <Button variant="outlined" size="small" startIcon={<MatrixIcon />}
                  onClick={() => setMatrixOpen(true)}>
            Matrix view
          </Button>
          <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setEditing({})}>
            Create Role
          </Button>
        </Stack>
      </Stack>

      {loading ? (
        <TableSkeleton rows={8} cols={5} />
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : (
        <Paper variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { fontWeight: 700, bgcolor: 'action.hover' } }}>
                <TableCell>Role name</TableCell>
                <TableCell>Display</TableCell>
                <TableCell align="right">Perms</TableCell>
                <TableCell align="right">Users</TableCell>
                <TableCell>Flags</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.map((r) => (
                <TableRow key={r.id} hover sx={r.disabled ? { '& td': { color: 'text.disabled' } } : undefined}>
                  <TableCell>
                    <Typography variant="body2" fontFamily="monospace" component="span">{r.name}</Typography>
                    {r.disabled && <Chip label="Disabled" size="small" variant="outlined" sx={{ ml: 1, height: 20, fontSize: 11 }} />}
                  </TableCell>
                  <TableCell>{r.displayName || '—'}</TableCell>
                  <TableCell align="right">
                    <Chip label={r.permissions?.length ?? r.permissionCount ?? 0} size="small" />
                  </TableCell>
                  <TableCell align="right">
                    <Chip label={r.userCount ?? 0} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    {r.isSystemRole && (
                      <Chip icon={<SystemIcon fontSize="small" />} label="System"
                            size="small" color="primary" variant="outlined" />
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => setEditing(r)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Clone (copy permissions to a new role)">
                      <IconButton size="small" color="primary"
                                  onClick={() => {
                                    setCloneTarget(r);
                                    setCloneName(''); setCloneDisplay('');
                                    setCloneError(null);
                                  }}>
                        <CloneIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={r.isSystemRole ? 'System role cannot be disabled' : r.disabled ? 'Enable' : 'Disable'}>
                      <span>
                        <IconButton size="small" color={r.disabled ? 'success' : 'warning'}
                                    disabled={r.isSystemRole}
                                    onClick={() => handleToggle(r)}
                                    aria-label={`${r.disabled ? 'Enable' : 'Disable'} role ${r.name}`}>
                          {r.disabled ? <EnableIcon fontSize="small" /> : <DisableIcon fontSize="small" />}
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {roles.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                      No roles found.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Paper>
      )}

      <RoleEditor
        open={!!editing}
        role={editing && editing.id ? editing : null}
        allPermissions={allPerms}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); fetchAll(); }}
      />
      <AdminRoleMatrixDialog
        open={matrixOpen}
        onClose={() => { setMatrixOpen(false); fetchAll(); }}
      />

      {/* Phase 4 Stage 9A — Clone role dialog */}
      <Dialog open={!!cloneTarget} onClose={() => !cloneSaving && setCloneTarget(null)}
              maxWidth="xs" fullWidth>
        <DialogTitle>Clone {cloneTarget?.displayName || cloneTarget?.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Creates a new non-system role that inherits every permission
              from <strong>{cloneTarget?.name}</strong>. You can edit the
              permission set on the new role immediately after cloning.
            </Typography>
            <TextField
              label="New role name" required fullWidth autoFocus
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
              helperText="UPPER_SNAKE_CASE — e.g. QA_REVIEWER_SITE_B"
            />
            <TextField
              label="Display name (optional)" fullWidth
              value={cloneDisplay}
              onChange={(e) => setCloneDisplay(e.target.value)}
              placeholder={cloneTarget?.displayName ? `${cloneTarget.displayName} (copy)` : ''}
            />
            {cloneError && <Alert severity="error" onClose={() => setCloneError(null)}>{cloneError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setCloneTarget(null)} disabled={cloneSaving}>Cancel</Button>
          <Button variant="contained" color="primary"
                  disabled={!cloneName.trim() || cloneSaving}
                  onClick={async () => {
                    setCloneSaving(true); setCloneError(null);
                    try {
                      await cloneRoleApi(cloneTarget.id, cloneName.trim(), cloneDisplay.trim() || null);
                      setCloneTarget(null);
                      await fetchAll();
                    } catch (err) {
                      setCloneError(err?.response?.data?.message || 'Clone failed.');
                    } finally { setCloneSaving(false); }
                  }}>
            {cloneSaving ? 'Cloning…' : 'Clone'}
          </Button>
        </DialogActions>
      </Dialog>

      {esign.element}
    </Box>
  );
};

export default AdminRoleTab;
