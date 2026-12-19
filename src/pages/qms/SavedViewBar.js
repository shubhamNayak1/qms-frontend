import React, { useEffect, useState } from 'react';
import {
  Box, Chip, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormControl, InputLabel, Select, MenuItem, Tooltip,
  Menu, Stack,
} from '@mui/material';
import {
  Star as StarIcon, StarBorder as StarBorderIcon,
  BookmarkAdd as SaveIcon, Block as DisableIcon, CheckCircleOutline as EnableIcon,
  MoreVert as MoreIcon,
} from '@mui/icons-material';
import {
  listSavedViewsApi, createSavedViewApi, disableSavedViewApi, enableSavedViewApi,
  setSavedViewDefaultApi,
} from '../../api/savedViewApi';
import { useAuth } from '../../store/AuthContext';

/**
 * SavedViewBar — pill strip above a list page.
 *
 * Fetches views for `moduleKey`, surfaces them as Chips, lets the caller
 * apply one (via `onApply(filters)`) or save the current filter bundle
 * as a new view. The caller owns the filter schema — we treat
 * `currentFilters` as an opaque object that we serialize/deserialize
 * as JSON. Default views get a filled star and auto-apply on first mount.
 */
const SavedViewBar = ({ moduleKey, currentFilters, onApply, onDefaultLoaded }) => {
  const { isSuperAdmin, user } = useAuth();
  const [views, setViews] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState('');
  const [scope, setScope] = useState('PRIVATE');
  const [busy, setBusy] = useState(false);
  const [menuView, setMenuView] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listSavedViewsApi(moduleKey)
      .then((r) => r.data?.data || [])
      .catch(() => [])
      .then((list) => {
        if (cancelled) return;
        setViews(list);
        const def = list.find((v) => v.isDefault);
        if (def && onDefaultLoaded) {
          try {
            const filters = JSON.parse(def.filtersJson || '{}');
            onDefaultLoaded(filters);
            setActiveId(def.id);
          } catch {
            // Malformed JSON — ignore, don't crash.
          }
        }
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleKey]);

  const apply = (view) => {
    try {
      const filters = JSON.parse(view.filtersJson || '{}');
      setActiveId(view.id);
      onApply(filters);
    } catch { /* silently ignore */ }
  };

  const openSave = () => {
    setName('');
    setScope('PRIVATE');
    setSaveOpen(true);
  };

  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        moduleKey,
        scope,
        filtersJson: JSON.stringify(currentFilters || {}),
      };
      const res = await createSavedViewApi(payload);
      const created = res.data?.data;
      setViews((prev) => [created, ...prev]);
      setActiveId(created.id);
      setSaveOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const setDefault = async (view) => {
    setBusy(true);
    try {
      await setSavedViewDefaultApi(view.id);
      setViews((prev) => prev.map((v) => ({
        ...v,
        isDefault: v.id === view.id,
      })));
    } finally {
      setBusy(false);
      setMenuAnchor(null);
    }
  };

  // Saved views are never deleted: a disabled view stays (greyed) for its owner and can be enabled again.
  const toggle = async (view) => {
    const turnOff = !view.disabled;
    setBusy(true);
    try {
      await (turnOff ? disableSavedViewApi(view.id) : enableSavedViewApi(view.id));
      setViews((prev) => prev.map((v) => (v.id === view.id
        ? { ...v, disabled: turnOff, isDefault: turnOff ? false : v.isDefault } : v)));
      if (turnOff && activeId === view.id) setActiveId(null);
    } finally {
      setBusy(false);
      setMenuAnchor(null);
    }
  };

  const canEdit = (view) =>
    isSuperAdmin || (user && view.ownerUserId === user.id);

  const scopeLabel = (s) =>
    s === 'DEPT' ? 'Dept' : s === 'GLOBAL' ? 'Global' : null;

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 1.5 }}>
      {views.map((v) => (
        <Chip
          key={v.id}
          size="small"
          clickable
          color={activeId === v.id ? 'primary' : 'default'}
          variant={activeId === v.id ? 'filled' : 'outlined'}
          sx={v.disabled ? { opacity: 0.55, textDecoration: 'line-through' } : undefined}
          title={v.disabled ? 'Disabled — use ⋮ to enable it again' : undefined}
          icon={v.isDefault ? <StarIcon fontSize="small" sx={{ color: '#F57C00 !important' }} /> : undefined}
          label={
            <Stack direction="row" alignItems="center" gap={0.5} sx={{ pr: 0.25 }}>
              <span>{v.name}</span>
              {scopeLabel(v.scope) && (
                <Box component="span" sx={{ fontSize: 10, color: 'text.secondary', fontWeight: 600 }}>
                  · {scopeLabel(v.scope)}
                </Box>
              )}
            </Stack>
          }
          onClick={() => !v.disabled && apply(v)}
          onDelete={canEdit(v) ? (e) => {
            e.stopPropagation();
            setMenuView(v);
            setMenuAnchor(e.currentTarget);
          } : undefined}
          deleteIcon={canEdit(v) ? <MoreIcon fontSize="small" /> : undefined}
        />
      ))}
      <Tooltip title="Save current filters as a view">
        <Button size="small" variant="text" startIcon={<SaveIcon fontSize="small" />} onClick={openSave}>
          Save view
        </Button>
      </Tooltip>

      <Menu
        anchorEl={menuAnchor}
        open={!!menuAnchor}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem onClick={() => menuView && setDefault(menuView)} disabled={busy || !!menuView?.disabled}>
          {menuView?.isDefault ? <StarIcon fontSize="small" sx={{ mr: 1 }} /> : <StarBorderIcon fontSize="small" sx={{ mr: 1 }} />}
          {menuView?.isDefault ? 'Default view' : 'Set as default'}
        </MenuItem>
        <MenuItem onClick={() => menuView && toggle(menuView)} disabled={busy}>
          {menuView?.disabled
            ? <><EnableIcon fontSize="small" sx={{ mr: 1 }} /> Enable</>
            : <><DisableIcon fontSize="small" sx={{ mr: 1 }} /> Disable</>}
        </MenuItem>
      </Menu>

      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Save view</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
            sx={{ mt: 1 }}
            placeholder={`e.g. "My overdue ${moduleKey} items"`}
          />
          <FormControl fullWidth sx={{ mt: 2 }}>
            <InputLabel>Scope</InputLabel>
            <Select value={scope} label="Scope" onChange={(e) => setScope(e.target.value)}>
              <MenuItem value="PRIVATE">Private — only me</MenuItem>
              <MenuItem value="DEPT" disabled={!user?.departmentId}>Dept — my department</MenuItem>
              {isSuperAdmin && <MenuItem value="GLOBAL">Global — everyone</MenuItem>}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSaveOpen(false)}>Cancel</Button>
          <Button onClick={save} variant="contained" disabled={busy || !name.trim()}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SavedViewBar;
