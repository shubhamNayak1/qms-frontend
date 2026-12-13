import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Alert,
  Box, Stack, Typography, Chip, TextField, MenuItem, IconButton,
  Tooltip, CircularProgress,
} from '@mui/material';
import {
  Undo as UndoIcon, Refresh as RefreshIcon, Search as SearchIcon,
  CheckBox as CheckedIcon, CheckBoxOutlineBlank as UncheckedIcon,
} from '@mui/icons-material';
import { getAllRolesFlatApi, assignPermissionsApi } from '../../api/roleApi';
import { getAllPermissionsFlatApi } from '../../api/permissionApi';
import useESignGuard from '../../hooks/useESignGuard';

/**
 * Block #12 — Role × Permission matrix.
 *
 * Fetches every role + every permission and renders them as a sticky-header
 * matrix. Each cell is a toggle; a click fires PATCH /roles/{id}/permissions
 * with the updated full set. An undo stack keeps the last 20 flips so a
 * mis-click is one button away. Every assignPermissions call is already
 * @Audited on the server, so toggles land in the audit trail.
 */
const AdminRoleMatrixDialog = ({ open, onClose }) => {
  const [roles,  setRoles]  = useState([]);
  const [perms,  setPerms]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');
  const [module, setModule] = useState('ALL');
  const [savingCell, setSavingCell] = useState(null);     // `${roleId}:${permId}`
  const [undoStack, setUndoStack] = useState([]);         // [{roleId, permId, prevIds}]
  const esign = useESignGuard();

  const fetchAll = async () => {
    setLoading(true); setError(null);
    try {
      const [r, p] = await Promise.all([getAllRolesFlatApi(), getAllPermissionsFlatApi()]);
      setRoles(r.data?.data || []);
      setPerms(p.data?.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to load matrix.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (open) { fetchAll(); setUndoStack([]); } }, [open]);

  const modules = useMemo(() => {
    const s = new Set(perms.map(p => p.module || 'MISC'));
    return ['ALL', ...Array.from(s).sort()];
  }, [perms]);

  const visiblePerms = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return perms
      .filter(p => module === 'ALL' || (p.module || 'MISC') === module)
      .filter(p => !q || p.name.toLowerCase().includes(q)
                      || (p.displayName || '').toLowerCase().includes(q))
      .sort((a, b) => (a.module || '').localeCompare(b.module || '')
                   || a.name.localeCompare(b.name));
  }, [perms, filter, module]);

  const hasPerm = (role, permId) =>
    (role.permissions || []).some(p => p.id === permId);

  const toggle = (role, perm) => {
    const prevIds = (role.permissions || []).map(p => p.id);
    const nextIds = hasPerm(role, perm.id)
      ? prevIds.filter(x => x !== perm.id)
      : [...prevIds, perm.id];
    const key = `${role.id}:${perm.id}`;
    esign.request({
      meaning: hasPerm(role, perm.id)
        ? `Revoke ${perm.name} from ${role.name}`
        : `Grant ${perm.name} to ${role.name}`,
      recordRef: `Role #${role.id}`,
      action: async () => {
        setSavingCell(key);
        try {
          await assignPermissionsApi(role.id, nextIds);
          setRoles(rs => rs.map(r => r.id === role.id
            ? { ...r, permissions: nextIds.map(id => perms.find(p => p.id === id)).filter(Boolean) }
            : r));
          setUndoStack(u => [{ roleId: role.id, permId: perm.id, prevIds, roleName: role.name, permName: perm.name }, ...u].slice(0, 20));
        } catch (e) {
          setError(e.response?.data?.message || 'Toggle failed.');
          throw e;
        } finally {
          setSavingCell(null);
        }
      },
    });
  };

  const undo = () => {
    const top = undoStack[0];
    if (!top) return;
    esign.request({
      meaning: `Undo: restore ${top.permName} state on ${top.roleName}`,
      recordRef: `Role #${top.roleId}`,
      action: async () => {
        try {
          await assignPermissionsApi(top.roleId, top.prevIds);
          setRoles(rs => rs.map(r => r.id === top.roleId
            ? { ...r, permissions: top.prevIds.map(id => perms.find(p => p.id === id)).filter(Boolean) }
            : r));
          setUndoStack(u => u.slice(1));
        } catch (e) {
          setError(e.response?.data?.message || 'Undo failed.');
          throw e;
        }
      },
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xl" fullWidth
            PaperProps={{ sx: { height: '85vh' } }}>
      <DialogTitle>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Box>
            <Typography variant="h6">Role × Permission matrix</Typography>
            <Typography variant="caption" color="text.secondary">
              Click any cell to toggle. Every change is e-signed and audited.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <Tooltip title={undoStack[0] ? `Undo: ${undoStack[0].permName} on ${undoStack[0].roleName}` : 'Nothing to undo'}>
              <span>
                <Button size="small" startIcon={<UndoIcon fontSize="small" />}
                        disabled={!undoStack[0] || esign.isPending} onClick={undo}>
                  Undo
                </Button>
              </span>
            </Tooltip>
            <IconButton size="small" onClick={fetchAll}><RefreshIcon fontSize="small" /></IconButton>
          </Stack>
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Stack direction="row" spacing={1.5} sx={{ pt: 1 }}>
          <TextField size="small" placeholder="Search permission…"
                     value={filter} onChange={(e) => setFilter(e.target.value)}
                     InputProps={{ startAdornment: <SearchIcon fontSize="small" sx={{ mr: 1 }} /> }}
                     sx={{ width: 240 }} />
          <TextField size="small" select label="Module" value={module}
                     onChange={(e) => setModule(e.target.value)} sx={{ minWidth: 180 }}>
            {modules.map(m => <MenuItem key={m} value={m}>{m}</MenuItem>)}
          </TextField>
          <Chip size="small" variant="outlined"
                label={`${roles.length} roles × ${visiblePerms.length} perms`} />
        </Stack>

        {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

        {loading ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Box sx={{ flex: 1, overflow: 'auto', border: '1px solid',
                     borderColor: 'divider', borderRadius: 1 }}>
            <Box component="table" sx={{
                borderCollapse: 'collapse', fontSize: 13, width: 'max-content', minWidth: '100%',
                '& th, & td': { border: '1px solid', borderColor: 'divider', padding: '4px 8px', whiteSpace: 'nowrap' },
                '& thead th': { position: 'sticky', top: 0, bgcolor: 'grey.100', zIndex: 2, writingMode: 'vertical-rl', transform: 'rotate(180deg)', height: 160, verticalAlign: 'bottom' },
                '& thead th:first-of-type': { writingMode: 'horizontal-tb', transform: 'none', textAlign: 'left', position: 'sticky', left: 0, zIndex: 3, bgcolor: 'grey.200' },
                '& tbody th': { position: 'sticky', left: 0, bgcolor: 'grey.50', zIndex: 1, textAlign: 'left', fontWeight: 600 },
              }}>
              <thead>
                <tr>
                  <th>Role \ Permission</th>
                  {visiblePerms.map(p => (
                    <th key={p.id} title={`${p.module || ''} · ${p.description || p.displayName || p.name}`}>
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roles.map(r => (
                  <tr key={r.id}>
                    <th>{r.displayName || r.name} <Typography component="span" variant="caption" color="text.secondary"> · {r.name}</Typography></th>
                    {visiblePerms.map(p => {
                      const on  = hasPerm(r, p.id);
                      const key = `${r.id}:${p.id}`;
                      const busy = savingCell === key;
                      return (
                        <td key={p.id} align="center"
                            style={{ cursor: busy ? 'wait' : 'pointer',
                                     background: on ? '#e6f4ea' : undefined }}
                            onClick={() => !busy && !esign.isPending && toggle(r, p)}>
                          {busy ? <CircularProgress size={14} />
                                : on ? <CheckedIcon fontSize="small" color="success" />
                                     : <UncheckedIcon fontSize="small" color="disabled" />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
          Changes take effect on each user's next token refresh (usually ≤ 1 min).
        </Typography>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
      {esign.element}
    </Dialog>
  );
};

export default AdminRoleMatrixDialog;
