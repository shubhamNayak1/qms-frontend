import React from 'react';
import { Autocomplete, TextField } from '@mui/material';

/** Choose one person, or several with `multiple`. Options: [{ id, name, username, department }]. */
const PeoplePicker = ({ options, value, onChange, multiple = false, ...field }) => (
  <Autocomplete
    size="small" fullWidth multiple={multiple} disableCloseOnSelect={multiple}
    options={options} value={value} onChange={(_, v) => onChange(v)}
    getOptionLabel={(p) => p.name || ''}
    isOptionEqualToValue={(a, b) => a.id === b.id}
    renderOption={(props, p) => (
      <li {...props} key={p.id}>
        <span>{p.name}<span style={{ opacity: 0.6, fontSize: 12 }}> · {[p.username, p.department].filter(Boolean).join(' · ')}</span></span>
      </li>
    )}
    renderInput={(params) => <TextField {...params} {...field} />}
  />
);

export default PeoplePicker;
