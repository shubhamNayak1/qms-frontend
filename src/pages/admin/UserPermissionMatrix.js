import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, Stack, TextField, Typography,
} from '@mui/material';
import {
  listUserOverridesBulkApi, upsertUserOverrideApi, removeUserOverrideApi,
} from '../../api/permissionApi';
import useESignGuard from '../../hooks/useESignGuard';
import PermissionTable, { LegendItem, Mark, PermissionFilters } from './PermissionTable';

/**
 * What one person may do: everything from their roles and positions, plus what
 * is given to them personally, minus what is blocked for them personally.
 */
const UserPermissionMatrix = ({ roles, perms, allUsers, positions }) => {
  const esign = useESignGuard();
  const [module, setModule]       = useState('ALL');
  const [search, setSearch]       = useState('');
  const [users, setUsers]         = useState([]);
  const [overrides, setOverrides] = useState({});   // userId → settings[]
  const [changes, setChanges]     = useState({});   // "userId:permId" → 'GRANT' | 'REVOKE' | 'END'
  const [saveOpen, setSaveOpen]   = useState(false);
  const [reason, setReason]       = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError]         = useState(null);
  const count = Object.keys(changes).length;

  const load = useCallback(async (ids) => {
    if (ids.length === 0) return;
    try {
      const { data } = await listUserOverridesBulkApi(ids);
      const map = data?.data || {};
      setOverrides((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, map[id] || []])) }));
    } catch (e) {
      setError(e.response?.data?.message || 'The personal settings could not be loaded.');
    }
  }, []);
  useEffect(() => {
    load(users.map((u) => u.id).filter((id) => !(id in overrides)));
  }, [users]); // eslint-disable-line react-hooks/exhaustive-deps

  const permIdsByRole = useMemo(() => Object.fromEntries(
    roles.map((r) => [r.name, new Set((r.permissions || []).map((p) => p.id))])), [roles]);
  const roleLabel = (name) => roles.find((r) => r.name === name)?.displayName || name;

  /** Where the person gets this permission from without a personal setting, or null. */
  const sourceOf = (user, perm) => {
    const role = (user.roles || []).map((r) => r.name || r).find((n) => permIdsByRole[n]?.has(perm.id));
    if (role) return `From the role ${roleLabel(role)}`;
    if (!String(perm.module).startsWith('QMS_')) return null;
    const held = (positions[user.id] || []).find((h) => permIdsByRole[h.roleName]?.has(perm.id));
    return held ? `As ${held.position} (same as the role ${roleLabel(held.roleName)})` : null;
  };
  // Ended settings stay listed on the server for history but no longer apply.
  const settingOf = (user, perm) => (overrides[user.id] || []).find((o) => o.permissionId === perm.id && !o.expired);

  const toggle = (user, perm) => setChanges((c) => {
    const key  = `${user.id}:${perm.id}`;
    const next = { ...c };
    if (key in next) delete next[key];
    else next[key] = settingOf(user, perm) ? 'END' : sourceOf(user, perm) ? 'REVOKE' : 'GRANT';
    return next;
  });

  const describe = ([key, type]) => {
    const [userId, permId] = key.split(':').map(Number);
    const perm = perms.find((p) => p.id === permId);
    return { key, type, userId, permId,
      user: allUsers.find((u) => u.id === userId),
      text: `${{ GRANT: 'Give', REVOKE: 'Block', END: 'Remove the personal setting for' }[type]} ${perm?.displayName || perm?.name}` };
  };
  const list = Object.entries(changes).map(describe);

  const save = () => {
    setSaveOpen(false);
    const names = [...new Set(list.map((c) => c.user?.username))].join(', ');
    esign.request({
      meaning: `Change ${count} permission${count === 1 ? '' : 's'} of ${names}`,
      recordRef: names.slice(0, 100),
      action: async () => {
        setError(null);
        try {
          for (const c of list) {
            if (c.type === 'END') await removeUserOverrideApi(c.userId, c.permId);
            else await upsertUserOverrideApi(c.userId, {
              permissionId: c.permId, grantType: c.type, reason: reason.trim() || null,
              expiresAt: expiresAt || null,
            });
            setChanges((prev) => { const next = { ...prev }; delete next[c.key]; return next; });
          }
          setReason(''); setExpiresAt('');
        } catch (e) {
          setError(e.response?.data?.message || 'The changes could not be saved.');
          throw e;
        } finally { load([...new Set(list.map((c) => c.userId))]); }
      },
    });
  };

  const ready = users.filter((u) => u.id in overrides);

  return (
    <Box>
      <Autocomplete
        multiple disableCloseOnSelect size="small" sx={{ mb: 1.5, maxWidth: 760 }}
        options={allUsers} value={users}
        onChange={(_e, v) => {
          setUsers(v);
          setChanges((c) => Object.fromEntries(Object.entries(c).filter(([k]) => v.some((u) => k.startsWith(`${u.id}:`)))));
        }}
        getOptionLabel={(u) => `${u.fullName || u.username} (${u.username})`}
        isOptionEqualToValue={(a, b) => a.id === b.id} limitTags={6}
        renderOption={(props, u, { selected }) => (
          <Box component="li" {...props} key={u.id}>
            <Checkbox size="small" checked={selected} />
            <Box>
              <Typography variant="body2">{u.fullName || u.username}</Typography>
              <Typography variant="caption" color="text.secondary">
                {[u.username, (u.roles || []).map((r) => roleLabel(r.name || r)).join(', ')].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
          </Box>
        )}
        renderInput={(params) => <TextField {...params} label="Users" placeholder={users.length ? '' : 'Pick one or more users'} />}
      />
      {error && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>{error}</Alert>}

      {users.length === 0 ? (
        <Alert severity="info">Pick one or more users to see what they may do, and to give or block single permissions for them.</Alert>
      ) : (
        <>
          <PermissionFilters perms={perms} module={module} search={search} onModule={setModule} onSearch={setSearch} />
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center" sx={{ mb: 1.5, minHeight: 34 }}>
            <LegendItem state="on">From a role or position</LegendItem>
            <LegendItem state="grant">Given to this person</LegendItem>
            <LegendItem state="block">Blocked for this person</LegendItem>
            <LegendItem state="off">Not allowed</LegendItem>
            <LegendItem state="off" changed>Changed, not saved yet</LegendItem>
            <Box sx={{ flex: 1 }} />
            {count > 0 && (
              <>
                <Typography variant="body2">{count} change{count === 1 ? '' : 's'} not saved</Typography>
                <Button size="small" onClick={() => setChanges({})}>Discard</Button>
                <Button size="small" variant="contained" onClick={() => setSaveOpen(true)} disabled={esign.isPending}>Save changes</Button>
              </>
            )}
          </Stack>
          {ready.length < users.length && !error && <CircularProgress size={18} sx={{ mb: 1 }} />}
          <PermissionTable
            perms={perms} module={module} search={search}
            columns={ready.map((u) => ({
              id: u.id, user: u, title: u.fullName || u.username,
              subtitle: [...new Set([
                ...(u.roles || []).map((r) => roleLabel(r.name || r)),
                ...(positions[u.id] || []).map((h) => h.position),
              ])].join(', '),
            }))}
            renderCell={({ user }, p) => {
              const change  = changes[`${user.id}:${p.id}`];
              const setting = settingOf(user, p);
              const source  = sourceOf(user, p);
              const type    = change === 'END' ? null : change || setting?.grantType;
              const state   = type === 'GRANT' ? 'grant' : type === 'REVOKE' ? 'block' : source ? 'on' : 'off';
              const until   = setting?.expiresAt ? ` until ${new Date(setting.expiresAt).toLocaleString()}` : '';
              const why     = change ? 'Changed, not saved yet. Click to undo.'
                : setting ? `${setting.grantType === 'GRANT' ? 'Given' : 'Blocked'} for this person${until}${setting.reason ? `: ${setting.reason}` : ''}. Click to remove this setting.`
                : source ? `${source}. Click to block it for this person.` : 'Not allowed. Click to give it to this person.';
              return (
                <Mark state={state} changed={!!change} onClick={() => toggle(user, p)} title={why}
                      aria-label={`${p.displayName || p.name}, ${user.username}: ${why}`} />
              );
            }}
          />
        </>
      )}

      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} maxWidth="sm" fullWidth
              disableRestoreFocus  /* the password box opens next and takes the focus */>
        <DialogTitle>Save {count} permission change{count === 1 ? '' : 's'}</DialogTitle>
        <DialogContent>
          <Box component="ul" sx={{ m: 0, mb: 2, pl: 2.5, maxHeight: 220, overflow: 'auto' }}>
            {list.map((c) => (
              <li key={c.key}>
                <Typography variant="body2">{c.text}: <strong>{c.user?.fullName || c.user?.username}</strong></Typography>
              </li>
            ))}
          </Box>
          {list.some((c) => c.type !== 'END') && (
            <Stack spacing={2}>
              <TextField label="Reason (optional)" fullWidth multiline rows={2} value={reason}
                         onChange={(e) => setReason(e.target.value)} inputProps={{ autoComplete: 'off', maxLength: 500 }} />
              <TextField label="Ends on (optional)" type="datetime-local" fullWidth value={expiresAt}
                         onChange={(e) => setExpiresAt(e.target.value)} InputLabelProps={{ shrink: true }}
                         helperText="After this time the person is back to what their role allows. Leave empty for no end." />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSaveOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save}>Continue</Button>
        </DialogActions>
      </Dialog>
      {esign.element}
    </Box>
  );
};

export default UserPermissionMatrix;
