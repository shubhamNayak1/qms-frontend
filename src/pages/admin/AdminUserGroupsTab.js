import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Button, Alert, Chip, Stack, Table, TableHead,
  TableRow, TableCell, TableBody, IconButton, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  FormControlLabel, Switch, Divider, Autocomplete, MenuItem, Select,
  InputLabel, FormControl,
} from '@mui/material';
import {
  Groups as GroupsIcon, Add as AddIcon, Edit as EditIcon,
  Block as RetireIcon, CheckCircleOutline as EnableIcon, Refresh as RefreshIcon,
  PersonAdd as AddMemberIcon, PersonRemove as RemoveMemberIcon,
} from '@mui/icons-material';
import {
  listUserGroupsApi, getUserGroupApi, createUserGroupApi, updateUserGroupApi,
  retireUserGroupApi, enableUserGroupApi, addUserGroupMemberApi, removeUserGroupMemberApi,
} from '../../api/userGroupApi';
import { getAllUsersApi } from '../../api/userApi';
import { RowsSkeleton } from '../../components/ui';

/*
 * AdminUserGroupsTab — Phase 4 Stage 8J frontend for Stage 8I (CFT).
 *
 * Two-pane layout:
 *   Left  — list of user groups (active by default; filter chip
 *           toggles retired).
 *   Right — selected group detail: metadata + member table with
 *           role column (MEMBER / LEAD) and add / remove actions.
 */

const PURPOSES = ['CFT', 'REVIEW_BOARD', 'TRAINING', 'APPROVAL', 'OTHER'];

const AdminUserGroupsTab = () => {
  const [groups, setGroups]       = useState([]);
  const [loading, setLoading]     = useState(true);
  const [activeOnly, setActiveOnly] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail]       = useState(null);
  const [users, setUsers]         = useState([]);
  const [err, setErr]             = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState('create'); // or 'edit'
  const [form, setForm] = useState({ code: '', name: '', description: '', purpose: 'CFT', isActive: true });
  const [saving, setSaving] = useState(false);

  const [memberForm, setMemberForm] = useState({ user: null, roleInGroup: 'MEMBER' });

  const loadGroups = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const resp = await listUserGroupsApi(activeOnly);
      const list = resp?.data?.data || resp?.data || [];
      setGroups(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Failed to load groups.');
    } finally { setLoading(false); }
  }, [activeOnly, selectedId]);

  const loadDetail = useCallback(async (id) => {
    if (!id) { setDetail(null); return; }
    try {
      const resp = await getUserGroupApi(id);
      setDetail(resp?.data?.data || resp?.data);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Failed to load group.');
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await getAllUsersApi());
    } catch { /* non-fatal; member picker just stays empty */ }
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);
  useEffect(() => { loadDetail(selectedId); }, [selectedId, loadDetail]);
  useEffect(() => { loadUsers(); }, [loadUsers]);

  const openCreate = () => {
    setEditorMode('create');
    setForm({ code: '', name: '', description: '', purpose: 'CFT', isActive: true });
    setEditorOpen(true);
  };
  const openEdit = () => {
    if (!detail) return;
    setEditorMode('edit');
    setForm({
      code: detail.code || '',
      name: detail.name || '',
      description: detail.description || '',
      purpose: detail.purpose || 'CFT',
      isActive: detail.isActive !== false,
    });
    setEditorOpen(true);
  };
  const closeEditor = () => { setEditorOpen(false); setSaving(false); };

  const saveGroup = async () => {
    if (!form.code || !form.name) { setErr('Code and name are required.'); return; }
    setSaving(true); setErr('');
    try {
      if (editorMode === 'create') {
        const resp = await createUserGroupApi(form);
        const created = resp?.data?.data || resp?.data;
        await loadGroups();
        if (created?.id) setSelectedId(created.id);
      } else {
        await updateUserGroupApi(selectedId, form);
        await loadGroups();
        await loadDetail(selectedId);
      }
      closeEditor();
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Save failed.');
    } finally { setSaving(false); }
  };

  // Groups are never deleted: they are disabled (members kept) and can be enabled again.
  const toggleGroup = async () => {
    if (!detail) return;
    const turnOff = detail.isActive !== false;
    if (turnOff && !window.confirm(`Disable group "${detail.name}"? Members are kept; the group is hidden by default and can be enabled again.`)) return;
    try {
      await (turnOff ? retireUserGroupApi(detail.id) : enableUserGroupApi(detail.id));
      setSelectedId(null); setDetail(null);
      await loadGroups();
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || (turnOff ? 'Disable failed.' : 'Enable failed.'));
    }
  };

  const addMember = async () => {
    if (!memberForm.user) { setErr('Pick a user.'); return; }
    try {
      await addUserGroupMemberApi(selectedId, {
        userId: memberForm.user.id,
        roleInGroup: memberForm.roleInGroup,
      });
      setMemberForm({ user: null, roleInGroup: 'MEMBER' });
      await loadDetail(selectedId);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Add member failed.');
    }
  };

  const removeMember = async (userId) => {
    if (!window.confirm('Remove this member from the group?')) return;
    try {
      await removeUserGroupMemberApi(selectedId, userId);
      await loadDetail(selectedId);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message || 'Remove failed.');
    }
  };

  const memberUserIds = useMemo(
    () => new Set((detail?.members || []).map((m) => m.userId)),
    [detail],
  );
  const addableUsers = useMemo(
    () => users.filter((u) => !memberUserIds.has(u.id)),
    [users, memberUserIds],
  );

  return (
    <Box sx={{ p: 2.5 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <GroupsIcon color="action" />
        <Typography variant="h6" fontWeight={700}>User groups</Typography>
        <Chip size="small" label={activeOnly ? 'Active only' : 'All'} onClick={() => setActiveOnly((v) => !v)} />
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Reload"><IconButton onClick={loadGroups} disabled={loading}><RefreshIcon /></IconButton></Tooltip>
        <Button startIcon={<AddIcon />} variant="contained" onClick={openCreate} size="small">New group</Button>
      </Stack>

      {err ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr('')}>{err}</Alert> : null}

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 300 }}>
          {loading ? (
            <Box sx={{ px: 2 }}><RowsSkeleton rows={5} /></Box>
          ) : groups.length === 0 ? (
            <Typography variant="body2" sx={{ p: 2 }} color="text.secondary">No user groups yet.</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Code</TableCell>
                  <TableCell>Name</TableCell>
                  <TableCell>Purpose</TableCell>
                  <TableCell align="right">Members</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.map((g) => (
                  <TableRow
                    key={g.id}
                    hover
                    selected={g.id === selectedId}
                    onClick={() => setSelectedId(g.id)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>{g.code}</TableCell>
                    <TableCell>{g.name}</TableCell>
                    <TableCell>
                      {g.purpose ? <Chip size="small" label={g.purpose} /> : null}
                    </TableCell>
                    <TableCell align="right">{g.memberCount ?? 0}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ flex: 2, p: 2, minHeight: 320 }}>
          {!detail ? (
            <Typography variant="body2" color="text.secondary">Select a group to see its members.</Typography>
          ) : (
            <>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Typography variant="subtitle1" fontWeight={700}>{detail.name}</Typography>
                <Chip size="small" label={detail.code} />
                {detail.purpose ? <Chip size="small" variant="outlined" label={detail.purpose} /> : null}
                {detail.isActive === false ? <Chip size="small" color="warning" label="Disabled" /> : null}
                <Box sx={{ flexGrow: 1 }} />
                <Tooltip title="Edit"><IconButton size="small" onClick={openEdit}><EditIcon fontSize="small" /></IconButton></Tooltip>
                <Tooltip title={detail.isActive === false ? 'Enable' : 'Disable'}>
                  <IconButton size="small" color={detail.isActive === false ? 'success' : 'error'} onClick={toggleGroup}
                              aria-label={`${detail.isActive === false ? 'Enable' : 'Disable'} group ${detail.name}`}>
                    {detail.isActive === false ? <EnableIcon fontSize="small" /> : <RetireIcon fontSize="small" />}
                  </IconButton>
                </Tooltip>
              </Stack>
              {detail.description ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{detail.description}</Typography>
              ) : null}

              <Divider sx={{ my: 1 }} />

              <Typography variant="overline" color="text.secondary">Members</Typography>

              <Stack direction="row" spacing={1} alignItems="center" sx={{ my: 1 }}>
                <Autocomplete
                  options={addableUsers}
                  getOptionLabel={(u) => `${u.fullName || u.firstName || ''} (${u.username})`}
                  value={memberForm.user}
                  onChange={(_e, v) => setMemberForm((f) => ({ ...f, user: v }))}
                  sx={{ flex: 1, minWidth: 220 }}
                  renderInput={(p) => <TextField {...p} size="small" label="Add user" />}
                />
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Role</InputLabel>
                  <Select
                    label="Role"
                    value={memberForm.roleInGroup}
                    onChange={(e) => setMemberForm((f) => ({ ...f, roleInGroup: e.target.value }))}
                  >
                    <MenuItem value="MEMBER">MEMBER</MenuItem>
                    <MenuItem value="LEAD">LEAD</MenuItem>
                  </Select>
                </FormControl>
                <Button startIcon={<AddMemberIcon />} variant="outlined" onClick={addMember} disabled={!memberForm.user}>
                  Add
                </Button>
              </Stack>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Full name</TableCell>
                    <TableCell>Username</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Added</TableCell>
                    <TableCell align="right">Remove</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(detail.members || []).map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.fullName}</TableCell>
                      <TableCell>{m.username}</TableCell>
                      <TableCell>
                        <Chip size="small"
                          label={m.roleInGroup}
                          color={m.roleInGroup === 'LEAD' ? 'primary' : 'default'} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption">
                          {m.addedAt ? new Date(m.addedAt).toLocaleDateString() : ''}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Remove">
                          <IconButton size="small" onClick={() => removeMember(m.userId)}>
                            <RemoveMemberIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </Paper>
      </Stack>

      <Dialog open={editorOpen} onClose={closeEditor} maxWidth="sm" fullWidth>
        <DialogTitle>{editorMode === 'create' ? 'New user group' : 'Edit user group'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Code" required value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              disabled={editorMode === 'edit'} />
            <TextField label="Name" required value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            <FormControl size="small">
              <InputLabel>Purpose</InputLabel>
              <Select label="Purpose" value={form.purpose}
                onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}>
                {PURPOSES.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField label="Description" value={form.description} multiline minRows={2}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            <FormControlLabel
              control={<Switch checked={!!form.isActive}
                onChange={(_e, v) => setForm((f) => ({ ...f, isActive: v }))} />}
              label="Active" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEditor} disabled={saving}>Cancel</Button>
          <Button onClick={saveGroup} variant="contained" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminUserGroupsTab;
