import React, { useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { assignPermissionsApi } from '../../api/roleApi';
import useESignGuard from '../../hooks/useESignGuard';
import PermissionTable, { LegendItem, Mark, PermissionFilters } from './PermissionTable';

/**
 * Which role has which permission. Ticks are collected first and saved
 * together, so many changes need one password.
 */
const RolePermissionMatrix = ({ roles, perms, onSaved }) => {
  const esign = useESignGuard();
  const [module, setModule]   = useState('ALL');
  const [search, setSearch]   = useState('');
  const [changes, setChanges] = useState({});      // "roleId:permId" → true (give) | false (take away)
  const [error, setError]     = useState(null);

  const has    = (role, permId) => (role.permissions || []).some((p) => p.id === permId);
  const locked = (role) => role.name === 'SUPER_ADMIN';
  const count  = Object.keys(changes).length;

  const toggle = (role, perm) => setChanges((c) => {
    const key  = `${role.id}:${perm.id}`;
    const next = { ...c };
    if (key in next) delete next[key]; else next[key] = !has(role, perm.id);
    return next;
  });

  const changedRoles = roles.filter((r) => Object.keys(changes).some((k) => k.startsWith(`${r.id}:`)));

  const save = () => esign.request({
    meaning: `Change ${count} permission${count === 1 ? '' : 's'} of ${changedRoles.map((r) => r.displayName || r.name).join(', ')}`,
    recordRef: changedRoles.map((r) => r.name).join(', ').slice(0, 100),
    action: async () => {
      setError(null);
      try {
        for (const role of changedRoles) {
          const ids = new Set((role.permissions || []).map((p) => p.id));
          Object.entries(changes).forEach(([k, give]) => {
            const [roleId, permId] = k.split(':').map(Number);
            if (roleId === role.id) { if (give) ids.add(permId); else ids.delete(permId); }
          });
          await assignPermissionsApi(role.id, [...ids]);   // one role at a time: each is its own audit entry
          setChanges((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith(`${role.id}:`))));
        }
      } catch (e) {
        setError(e.response?.data?.message || 'The changes could not be saved.');
        throw e;
      } finally { onSaved(); }
    },
  });

  return (
    <Box>
      <PermissionFilters perms={perms} module={module} search={search} onModule={setModule} onSearch={setSearch} />
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center" sx={{ mb: 1.5, minHeight: 34 }}>
        <LegendItem state="on">Role has it</LegendItem>
        <LegendItem state="off">Role does not have it</LegendItem>
        <LegendItem state="on" changed>Changed, not saved yet</LegendItem>
        <Box sx={{ flex: 1 }} />
        {count > 0 && (
          <>
            <Typography variant="body2">{count} change{count === 1 ? '' : 's'} not saved</Typography>
            <Button size="small" onClick={() => setChanges({})}>Discard</Button>
            <Button size="small" variant="contained" onClick={save} disabled={esign.isPending}>Save changes</Button>
          </>
        )}
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>{error}</Alert>}
      <PermissionTable
        perms={perms} module={module} search={search}
        columns={roles.map((r) => ({ id: r.id, role: r, title: r.displayName || r.name }))}
        renderCell={({ role }, p) => {
          const key = `${role.id}:${p.id}`;
          const on  = key in changes ? changes[key] : has(role, p.id);
          const who = role.displayName || role.name;
          return (
            <Mark state={on ? 'on' : 'off'} changed={key in changes} disabled={locked(role)}
                  onClick={() => toggle(role, p)} role="checkbox" aria-checked={on}
                  aria-label={`${p.displayName || p.name}, ${who}`}
                  title={locked(role) ? 'The system administrator role cannot be changed here' : `${who}: ${on ? 'click to take away' : 'click to give'}`} />
          );
        }}
      />
      {esign.element}
    </Box>
  );
};

export default RolePermissionMatrix;
