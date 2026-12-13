import React, { useEffect, useState } from 'react';
import {
  Box, Button, Stack, Typography, TextField, MenuItem, IconButton,
  Paper, Chip, Alert, Checkbox, FormControlLabel, Snackbar,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  Dialog, DialogTitle, DialogContent, DialogActions, Tooltip,
  CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon,
  DeleteOutline as DeleteIcon,
  Save as SaveIcon,
  PlayArrow as RunIcon,
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  Edit as EditIcon,
  ArrowUpward as AscIcon,
  ArrowDownward as DescIcon,
} from '@mui/icons-material';
import {
  getCustomReportFieldsApi,
  listCustomReportsApi,
  createCustomReportApi,
  updateCustomReportApi,
  deleteCustomReportApi,
  previewCustomReportApi,
  downloadCustomReportApi,
} from '../../api/customReportApi';
import useResponsiveDialog from '../../hooks/useResponsiveDialog';

// ── Operator catalog (matches backend CustomReportCompiler) ──
const OP_LABELS = {
  EQ: 'equals',
  NEQ: 'not equals',
  IN: 'in',
  NOT_IN: 'not in',
  LIKE: 'contains',
  GT: '>',
  GTE: '≥',
  LT: '<',
  LTE: '≤',
  BETWEEN: 'between',
  IS_NULL: 'is empty',
  IS_NOT_NULL: 'is not empty',
};

const MULTI_OPS   = new Set(['IN', 'NOT_IN']);
const RANGE_OPS   = new Set(['BETWEEN']);
const UNARY_OPS   = new Set(['IS_NULL', 'IS_NOT_NULL']);

const DEFAULT_SPEC = {
  columns: ['record_type', 'record_number', 'title', 'status', 'priority', 'department', 'assigned_to_name', 'created_at'],
  filters: [],
  sort:    [{ field: 'created_at', dir: 'DESC' }],
  limit:   5000,
};

const emptyFilter = (field) => ({ field, op: 'EQ', value: '', values: [] });

const fmtCell = (v) => {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : String(v);
  const s = String(v);
  return s.length > 80 ? s.slice(0, 77) + '…' : s;
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
};

const CustomReportsPage = () => {
  const dlg = useResponsiveDialog();
  const [fields,   setFields]   = useState({ columns: [], operators: [], defaultLimit: 5000, maxLimit: 100000 });
  const [reports,  setReports]  = useState([]);
  const [editing,  setEditing]  = useState(null);   // null = list view, {id|null, name, description, shared, definition}
  const [preview,  setPreview]  = useState([]);
  const [previewing, setPreviewing] = useState(false);
  const [previewErr, setPreviewErr] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [snack,    setSnack]    = useState(null);

  // ── Initial load ──
  useEffect(() => {
    getCustomReportFieldsApi()
      .then(({ data }) => setFields(data?.data || data))
      .catch(() => {});
    refreshList();
  }, []);

  const refreshList = () =>
    listCustomReportsApi()
      .then(({ data }) => setReports(data?.data || data || []))
      .catch(() => {});

  // ── Editing helpers ──
  const startNew = () => setEditing({
    id: null, name: '', description: '', shared: false,
    definition: JSON.parse(JSON.stringify(DEFAULT_SPEC)),
  });
  const startEdit = (r) => setEditing({
    id: r.id, name: r.name, description: r.description || '',
    shared: !!r.shared, definition: r.definition,
  });
  const cancelEdit = () => { setEditing(null); setPreview([]); setPreviewErr(null); };

  const patch = (changes) => setEditing((p) => ({ ...p, ...changes }));
  const patchSpec = (changes) =>
    setEditing((p) => ({ ...p, definition: { ...p.definition, ...changes } }));

  const toggleColumn = (key) => {
    const cur = editing.definition.columns || [];
    const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
    patchSpec({ columns: next });
  };

  const addFilter = () => {
    const field = fields.columns[0]?.key || 'record_type';
    patchSpec({ filters: [...(editing.definition.filters || []), emptyFilter(field)] });
  };
  const removeFilter = (i) =>
    patchSpec({ filters: editing.definition.filters.filter((_, idx) => idx !== i) });
  const updateFilter = (i, changes) =>
    patchSpec({
      filters: editing.definition.filters.map((f, idx) => idx === i ? { ...f, ...changes } : f),
    });

  const addSort = () => {
    const field = fields.columns[0]?.key || 'created_at';
    patchSpec({ sort: [...(editing.definition.sort || []), { field, dir: 'ASC' }] });
  };
  const removeSort = (i) =>
    patchSpec({ sort: editing.definition.sort.filter((_, idx) => idx !== i) });
  const updateSort = (i, changes) =>
    patchSpec({
      sort: editing.definition.sort.map((s, idx) => idx === i ? { ...s, ...changes } : s),
    });

  // ── Actions ──
  const runPreview = () => {
    setPreviewing(true);
    setPreviewErr(null);
    // Normalise the filter shape so the server never sees stale fields.
    const spec = normalise(editing.definition);
    previewCustomReportApi(spec, 50)
      .then(({ data }) => setPreview(data?.data || data || []))
      .catch((e) => setPreviewErr(e?.response?.data?.message || e.message))
      .finally(() => setPreviewing(false));
  };

  const confirmSave = () => setSaveOpen(true);
  const doSave = () => {
    const payload = {
      name: editing.name?.trim(),
      description: editing.description?.trim() || null,
      shared: !!editing.shared,
      definition: normalise(editing.definition),
    };
    const p = editing.id
      ? updateCustomReportApi(editing.id, payload)
      : createCustomReportApi(payload);
    p.then(({ data }) => {
      const row = data?.data || data;
      setSnack({ severity: 'success', message: `Report ${editing.id ? 'updated' : 'created'}.` });
      setSaveOpen(false);
      setEditing({ ...editing, id: row.id });
      refreshList();
    }).catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || e.message }));
  };

  const doDelete = (r) => {
    if (!window.confirm(`Delete report "${r.name}"?`)) return;
    deleteCustomReportApi(r.id)
      .then(() => { setSnack({ severity: 'success', message: 'Report deleted.' }); refreshList(); })
      .catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || e.message }));
  };

  const doDownload = (r, format) => {
    downloadCustomReportApi(r.id, format)
      .then((res) => {
        const cd = res.headers?.['content-disposition'] || '';
        const match = /filename="?([^";]+)"?/.exec(cd);
        const name = match ? match[1] : `${r.name}_${new Date().toISOString().slice(0,10)}.${format.toLowerCase()}`;
        downloadBlob(res.data, name);
      })
      .catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || e.message }));
  };

  // ── List view ──
  if (!editing) {
    return (
      <Box sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h5" fontWeight={700} sx={{ flex: 1 }}>Custom reports</Typography>
          <Tooltip title="Refresh"><IconButton onClick={refreshList}><RefreshIcon /></IconButton></Tooltip>
          <Button variant="contained" startIcon={<AddIcon />} onClick={startNew}>New report</Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Build a report over the unified <code>bi_qms_records</code> view — pick columns,
          chain filters, add sorts, and preview live. Every column and operator is
          allow-listed server-side; values are bound as parameters.
        </Typography>

        <Paper variant="outlined" sx={{ borderRadius: 2 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell align="center">Shared</TableCell>
                  <TableCell>Updated</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {reports.length === 0 && (
                  <TableRow><TableCell colSpan={5} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                    No reports yet. Click "New report" to build one.
                  </TableCell></TableRow>
                )}
                {reports.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{r.name}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{r.description || '—'}</TableCell>
                    <TableCell align="center">
                      {r.shared ? <Chip size="small" label="Shared" color="primary" variant="outlined" /> : '—'}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{r.updatedAt ? new Date(r.updatedAt).toLocaleString() : '—'}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="Open"><IconButton size="small" onClick={() => startEdit(r)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Download XLSX"><IconButton size="small" onClick={() => doDownload(r, 'XLSX')}><DownloadIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Delete"><IconButton size="small" onClick={() => doDelete(r)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        <Snackbar open={!!snack} autoHideDuration={4000} onClose={() => setSnack(null)}>
          {snack ? <Alert severity={snack.severity} onClose={() => setSnack(null)}>{snack.message}</Alert> : <div/>}
        </Snackbar>
      </Box>
    );
  }

  // ── Builder view ──
  const spec = editing.definition;
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }} spacing={1}>
        <Button onClick={cancelEdit}>← Back</Button>
        <Typography variant="h5" fontWeight={700} sx={{ flex: 1 }}>
          {editing.id ? `Edit · ${editing.name || 'Untitled'}` : 'New report'}
        </Typography>
        <Button startIcon={<RunIcon />} onClick={runPreview} disabled={previewing}>
          {previewing ? 'Running…' : 'Preview'}
        </Button>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={confirmSave}>Save</Button>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px 1fr' }, gap: 2 }}>
        {/* Column rail */}
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Columns</Typography>
          <Stack>
            {(fields.columns || []).map((c) => (
              <FormControlLabel key={c.key}
                control={<Checkbox size="small"
                                   checked={(spec.columns || []).includes(c.key)}
                                   onChange={() => toggleColumn(c.key)} />}
                label={<Typography variant="body2">{c.label}</Typography>}
              />
            ))}
          </Stack>
        </Paper>

        {/* Right pane */}
        <Box>
          {/* Filters */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2 }}>
            <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>Filters (all must match)</Typography>
              <Button size="small" startIcon={<AddIcon />} onClick={addFilter}>Add filter</Button>
            </Stack>
            {(spec.filters || []).length === 0 && (
              <Typography variant="body2" color="text.secondary">No filters — the report returns every row.</Typography>
            )}
            {(spec.filters || []).map((f, i) => (
              <FilterRow key={i} index={i} filter={f}
                         columns={fields.columns || []}
                         operators={fields.operators || Object.keys(OP_LABELS)}
                         onChange={(c) => updateFilter(i, c)}
                         onRemove={() => removeFilter(i)} />
            ))}
          </Paper>

          {/* Sort + limit */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2 }}>
            <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>Sort &amp; limit</Typography>
              <Button size="small" startIcon={<AddIcon />} onClick={addSort}>Add sort</Button>
            </Stack>
            {(spec.sort || []).map((s, i) => (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} key={i} sx={{ mb: 1, alignItems: { sm: 'center' } }}>
                <TextField select size="small" value={s.field} label="Field"
                           onChange={(e) => updateSort(i, { field: e.target.value })}
                           sx={{ minWidth: 200 }}>
                  {(fields.columns || []).map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
                </TextField>
                <TextField select size="small" value={s.dir} label="Direction"
                           onChange={(e) => updateSort(i, { dir: e.target.value })}
                           sx={{ minWidth: 140 }}>
                  <MenuItem value="ASC"><AscIcon fontSize="small" sx={{ mr: 1, verticalAlign: 'middle' }}/>Ascending</MenuItem>
                  <MenuItem value="DESC"><DescIcon fontSize="small" sx={{ mr: 1, verticalAlign: 'middle' }}/>Descending</MenuItem>
                </TextField>
                <IconButton size="small" onClick={() => removeSort(i)}><DeleteIcon fontSize="small" /></IconButton>
              </Stack>
            ))}
            <TextField type="number" size="small" label="Row limit"
                       value={spec.limit || ''}
                       onChange={(e) => patchSpec({ limit: Number(e.target.value) || null })}
                       helperText={`Server hard max: ${fields.maxLimit?.toLocaleString?.() || '100,000'}`}
                       sx={{ mt: 1, maxWidth: 240 }} />
          </Paper>

          {/* Preview */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>
                Preview {preview.length ? `· ${preview.length} rows (capped at 50)` : ''}
              </Typography>
              {previewing && <CircularProgress size={18} />}
            </Stack>
            {previewErr && <Alert severity="error" sx={{ mb: 1 }}>{previewErr}</Alert>}
            {preview.length === 0 && !previewing && !previewErr && (
              <Typography variant="body2" color="text.secondary">
                Click Preview to see up to 50 rows with the current definition.
              </Typography>
            )}
            {preview.length > 0 && (
              <TableContainer sx={{ maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {Object.keys(preview[0]).map((h) => (
                        <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {preview.map((row, i) => (
                      <TableRow key={i}>
                        {Object.keys(preview[0]).map((h) => (
                          <TableCell key={h}>{fmtCell(row[h])}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Box>
      </Box>

      {/* Save dialog */}
      <Dialog open={saveOpen} onClose={() => setSaveOpen(false)} maxWidth="sm" fullWidth {...dlg}>
        <DialogTitle>Save report</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" required value={editing.name}
                       onChange={(e) => patch({ name: e.target.value })} fullWidth size="small" />
            <TextField label="Description" multiline minRows={2}
                       value={editing.description}
                       onChange={(e) => patch({ description: e.target.value })} fullWidth size="small" />
            <FormControlLabel
              control={<Checkbox checked={!!editing.shared} onChange={(e) => patch({ shared: e.target.checked })} />}
              label="Share with everyone who has Reports access (read-only for others)" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSaveOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={doSave} disabled={!editing.name?.trim()}>Save</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!snack} autoHideDuration={4000} onClose={() => setSnack(null)}>
        {snack ? <Alert severity={snack.severity} onClose={() => setSnack(null)}>{snack.message}</Alert> : <div/>}
      </Snackbar>
    </Box>
  );
};

// ── Shape helpers ──

// Strip stale value/values on a filter so the backend compiler
// never sees fields that don't match the operator.
const normalise = (spec) => {
  const filters = (spec.filters || []).map((f) => {
    const base = { field: f.field, op: f.op };
    if (UNARY_OPS.has(f.op)) return base;
    if (MULTI_OPS.has(f.op) || RANGE_OPS.has(f.op)) {
      return { ...base, values: splitValues(f.values ?? f.value) };
    }
    return { ...base, value: f.value };
  });
  const sort = (spec.sort || []).map((s) => ({ field: s.field, dir: s.dir || 'ASC' }));
  return {
    columns: (spec.columns || []).slice(),
    filters,
    sort,
    limit:   spec.limit || null,
  };
};

const splitValues = (v) => {
  if (Array.isArray(v)) return v.filter((x) => x !== '' && x != null);
  if (v == null || v === '') return [];
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
};

// ── FilterRow ─────────────────────────────────────────────────

const FilterRow = ({ filter, columns, operators, onChange, onRemove }) => {
  const isMulti   = MULTI_OPS.has(filter.op);
  const isRange   = RANGE_OPS.has(filter.op);
  const isUnary   = UNARY_OPS.has(filter.op);
  const valuesStr = Array.isArray(filter.values) ? filter.values.join(', ') : '';

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1, alignItems: { sm: 'center' } }}>
      <TextField select size="small" value={filter.field} label="Field"
                 onChange={(e) => onChange({ field: e.target.value })}
                 sx={{ minWidth: 200 }}>
        {columns.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
      </TextField>
      <TextField select size="small" value={filter.op} label="Op"
                 onChange={(e) => onChange({ op: e.target.value })}
                 sx={{ minWidth: 160 }}>
        {operators.map((op) => <MenuItem key={op} value={op}>{OP_LABELS[op] || op}</MenuItem>)}
      </TextField>
      {!isUnary && (isMulti ? (
        <TextField size="small" fullWidth label="Values (comma-separated)"
                   value={valuesStr}
                   onChange={(e) => onChange({ values: e.target.value.split(',').map((s) => s.trim()) })} />
      ) : isRange ? (
        <>
          <TextField size="small" label="From"
                     value={filter.values?.[0] ?? ''}
                     onChange={(e) => onChange({ values: [e.target.value, filter.values?.[1] ?? ''] })} />
          <TextField size="small" label="To"
                     value={filter.values?.[1] ?? ''}
                     onChange={(e) => onChange({ values: [filter.values?.[0] ?? '', e.target.value] })} />
        </>
      ) : (
        <TextField size="small" fullWidth label="Value"
                   value={filter.value ?? ''}
                   onChange={(e) => onChange({ value: e.target.value })} />
      ))}
      <IconButton size="small" onClick={onRemove}><DeleteIcon fontSize="small" /></IconButton>
    </Stack>
  );
};

export default CustomReportsPage;
