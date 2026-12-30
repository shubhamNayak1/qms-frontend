import React, { useEffect, useState } from 'react';
import { Badge, Box, Button, MenuItem, Popover, TextField } from '@mui/material';
import { FilterList as FilterIcon } from '@mui/icons-material';
import { getDmsPeopleApi } from '../../api/dmsApi';
import { listDepartmentsApi } from '../../api/orgApi';
import PeoplePicker from './PeoplePicker';

export const NO_FILTERS = { department: '', owner: null, version: '', effectiveFrom: '', effectiveTo: '', reviewFrom: '', reviewTo: '', copies: '', keep: '' };

/** The filters as search parameters. The library only holds current versions, so it has no version filter. */
export const filterParams = (f, view) => {
  const { owner, ...rest } = f;
  if (view === 'library') { delete rest.version; delete rest.keep; }
  return Object.fromEntries(Object.entries({ ...rest, ownerId: owner?.id }).filter(([, v]) => v));
};

const DocumentFilters = ({ value, view, onChange, canChooseOwner, canSeeCopies }) => {
  const [anchor, setAnchor] = useState(null);
  const [people, setPeople] = useState([]);
  const [departments, setDepartments] = useState([]);
  const open = !!anchor;
  useEffect(() => {
    if (!open) return;
    if (canChooseOwner) getDmsPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {});
    listDepartmentsApi().then(({ data }) => setDepartments((data?.data || []).map((d) => d.name).filter(Boolean))).catch(() => {});
  }, [open, canChooseOwner]);
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const date = (key, label) => (
    <TextField type="date" size="small" label={label} value={value[key]} onChange={set(key)} InputLabelProps={{ shrink: true }} />
  );
  const count = Object.keys(filterParams(value, view)).length;
  return (
    <>
      <Badge badgeContent={count} color="primary">
        <Button size="small" variant="outlined" startIcon={<FilterIcon />} onClick={(e) => setAnchor(e.currentTarget)}>Filters</Button>
      </Badge>
      <Popover open={open} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Box sx={{ p: 2, width: 380, maxWidth: '90vw', display: 'grid', gap: 2 }}>
          <TextField select size="small" label="Department" value={value.department} onChange={set('department')}>
            <MenuItem value="">All departments</MenuItem>
            {departments.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
          </TextField>
          {canChooseOwner && <PeoplePicker label="Owner" options={people} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
          {view !== 'library' && <TextField size="small" label="Version" value={value.version} onChange={set('version')} placeholder="1.0" />}
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            {date('effectiveFrom', 'Effective from')}{date('effectiveTo', 'Effective until')}
            {date('reviewFrom', 'Review from')}{date('reviewTo', 'Review until')}
          </Box>
          {canSeeCopies && (
            <TextField select size="small" label="Numbered copies" value={value.copies} onChange={set('copies')}>
              <MenuItem value="">Does not matter</MenuItem>
              <MenuItem value="ANY">Has copies outstanding</MenuItem>
              <MenuItem value="RECALLED">Has recalled copies outstanding</MenuItem>
              <MenuItem value="NONE">No copies outstanding</MenuItem>
            </TextField>
          )}
          {view !== 'library' && (
            <TextField select size="small" label="Archive" value={value.keep} onChange={set('keep')} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
              <MenuItem value="">Not in the archive</MenuItem>
              <MenuItem value="ARCHIVED">In the archive</MenuItem>
              <MenuItem value="RETENTION_ENDED">Retention time is over</MenuItem>
              <MenuItem value="ON_HOLD">On legal hold</MenuItem>
            </TextField>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Button onClick={() => onChange(NO_FILTERS)} disabled={!count}>Clear filters</Button>
            <Button variant="contained" onClick={() => setAnchor(null)}>Done</Button>
          </Box>
        </Box>
      </Popover>
    </>
  );
};

export default DocumentFilters;
