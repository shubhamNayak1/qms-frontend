import React from 'react';
import { Box, Paper, Stack, TextField, MenuItem, InputAdornment, Typography } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { groupPermissions } from './permissionGroups';

const MARKS = {
  on:    { glyph: '✓', bg: '#E8F0FE', fg: '#1565C0' },
  grant: { glyph: '✓', bg: '#2E7D32', fg: '#fff' },
  block: { glyph: '✕', bg: '#C62828', fg: '#fff' },
  off:   { glyph: '',  bg: '#fff',    fg: '#9AA5B1' },
};

export const Mark = ({ state, changed, ...rest }) => {
  const m = MARKS[state];
  return (
    <Box component="button" type="button" {...rest}
         sx={{ width: 24, height: 24, p: 0, borderRadius: 0.75, fontSize: 14, lineHeight: 1, fontWeight: 700,
               bgcolor: m.bg, color: m.fg, cursor: 'pointer',
               border: '1px solid', borderColor: state === 'off' ? '#C4CCD6' : m.bg,
               outline: changed ? '2px solid #F9A825' : 'none', outlineOffset: '1px',
               '&:focus-visible': { boxShadow: '0 0 0 3px rgba(21,101,192,.45)' },
               '&:disabled': { cursor: 'default', opacity: 0.55 } }}>
      {m.glyph}
    </Box>
  );
};

export const LegendItem = ({ state, changed, children }) => (
  <Stack direction="row" alignItems="center" spacing={0.75}>
    <Mark state={state} changed={changed} disabled tabIndex={-1} aria-hidden />
    <Typography variant="caption">{children}</Typography>
  </Stack>
);

export const PermissionFilters = ({ perms, module, search, onModule, onSearch }) => (
  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
    <TextField size="small" select label="Module" value={module} sx={{ minWidth: 250 }}
               onChange={(e) => onModule(e.target.value)}>
      <MenuItem value="ALL">All modules</MenuItem>
      {groupPermissions(perms).map((g) => (
        <MenuItem key={g.module} value={g.module}>{g.label} ({g.perms.length})</MenuItem>
      ))}
    </TextField>
    <TextField size="small" placeholder="Search permission" value={search} sx={{ minWidth: 260 }}
               onChange={(e) => onSearch(e.target.value)}
               inputProps={{ 'aria-label': 'Search permission', autoComplete: 'off' }}
               InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
  </Stack>
);

/**
 * Permissions down the side, roles or users across the top.
 *   columns     [{ id, title, subtitle }]
 *   renderCell  (column, permission) => cell content
 */
const PermissionTable = ({ perms, module, search, columns, renderCell }) => {
  const groups = groupPermissions(perms, { module, search });
  return (
    <Paper variant="outlined" sx={{ overflow: 'auto', maxHeight: 'calc(100vh - 330px)', minHeight: 260 }}>
      <Box component="table" sx={{
        borderCollapse: 'separate', borderSpacing: 0, fontSize: 13, minWidth: '100%',
        '& th, & td': { borderBottom: '1px solid', borderColor: 'divider' },
        '& thead th': { position: 'sticky', top: 0, bgcolor: '#F4F6F9', zIndex: 2, p: 1, minWidth: 104, verticalAlign: 'bottom' },
        '& thead th:first-of-type, & tbody th.perm': { position: 'sticky', left: 0, textAlign: 'left', minWidth: 290, maxWidth: 360 },
        '& thead th:first-of-type': { zIndex: 3 },
        '& tbody th.perm': { bgcolor: 'background.paper', zIndex: 1, fontWeight: 400, px: 1.5, py: 0.75 },
        '& tbody tr:hover th.perm, & tbody tr:hover td': { bgcolor: '#FAFBFD' },
        '& tbody th.group': { textAlign: 'left', bgcolor: '#EEF2F7', fontWeight: 700, px: 1.5, py: 0.75 },
        '& tbody th.group span': { position: 'sticky', left: 12 },
        '& td': { textAlign: 'center', p: 0.5 },
      }}>
        <thead>
          <tr>
            <th scope="col">Permission</th>
            {columns.map((c) => (
              <th key={c.id} scope="col">
                <Typography variant="caption" component="div" fontWeight={700} sx={{ lineHeight: 1.25 }}>{c.title}</Typography>
                {c.subtitle && (
                  <Typography variant="caption" component="div" color="text.secondary" sx={{ lineHeight: 1.25, fontWeight: 400 }}>
                    {c.subtitle}
                  </Typography>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <React.Fragment key={g.module}>
              <tr><th className="group" colSpan={columns.length + 1}><span>{g.label}</span></th></tr>
              {g.perms.map((p) => (
                <tr key={p.id}>
                  <th className="perm" scope="row" title={`${p.name}${p.description ? ` · ${p.description}` : ''}`}>
                    {p.displayName || p.name}
                    {p.description && p.description !== p.displayName && (
                      <Typography variant="caption" component="div" color="text.secondary" sx={{ lineHeight: 1.3 }}>
                        {p.description}
                      </Typography>
                    )}
                  </th>
                  {columns.map((c) => <td key={c.id}>{renderCell(c, p)}</td>)}
                </tr>
              ))}
            </React.Fragment>
          ))}
          {groups.length === 0 && (
            <tr><td colSpan={columns.length + 1}>
              <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>No permission matches this search.</Typography>
            </td></tr>
          )}
        </tbody>
      </Box>
    </Paper>
  );
};

export default PermissionTable;
