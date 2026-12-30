import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, InputAdornment, MenuItem, Switch, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon, Place as PlaceIcon, Search as SearchIcon } from '@mui/icons-material';
import DataTable from '../../components/DataTable';
import { EmptyState, UI } from '../../components/ui';
import { addPlaceApi, getPlaceLabelApi, getPlacesApi, saveDocumentDownload, savePlaceApi } from '../../api/dmsApi';
import { listDepartmentsApi } from '../../api/orgApi';
import { blobErrorMessage } from '../../utils/helpers';
import { DocumentPicker } from './ChangeViews';

export const PLACE_KINDS = { ROOM: 'Room', LINE: 'Line', EQUIPMENT: 'Equipment', OTHER: 'Other' };
const NEW = { name: '', kind: 'ROOM', department: '', active: true, documents: [] };

export const placeDocText = (d) => (d.state === 'CURRENT' ? `v${d.version}` : d.state === 'PROTECTED' ? `v${d.version}, protected` : 'nothing in use');

const PlaceDialog = ({ place, canEdit, onClose, onSaved, onOpenDoc }) => {
  const [form, setForm] = useState(NEW);
  const [departments, setDepartments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!place) return;
    setForm({ ...NEW, ...place, department: place.department || '' }); setError(null);
    if (canEdit) listDepartmentsApi().then(({ data }) => setDepartments((data?.data || []).map((d) => d.name).filter(Boolean))).catch(() => {});
  }, [place, canEdit]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const run = async (work, fallback) => {
    setBusy(true); setError(null);
    try { await work(); } catch (err) { setError(await blobErrorMessage(err, fallback)); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const body = { name: form.name.trim(), kind: form.kind, department: form.department || undefined, active: form.active, docNumbers: form.documents.map((d) => d.docNumber) };
    await (place.id ? savePlaceApi(place.id, body) : addPlaceApi(body));
    onSaved(place.id ? 'Place saved.' : 'Place added. Print its QR code and put it up.');
  }, 'This was not saved.');
  const label = () => run(async () => saveDocumentDownload(await getPlaceLabelApi(place.id), `${place.name} QR code.pdf`), 'The QR code could not be made.');
  const addDoc = (d) => d && setForm((f) => (f.documents.some((x) => x.docNumber === d.docNumber) ? f
    : { ...f, documents: [...f.documents, { docNumber: d.docNumber, id: d.id, title: d.title, version: d.version, state: 'CURRENT' }] }));
  return (
    <Dialog open={!!place} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{place?.id ? place.name : 'New place'}</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {canEdit && (
          <>
            <TextField size="small" required label="Name" value={form.name} onChange={set('name')} placeholder="Mixing room 2" inputProps={{ maxLength: 150 }} />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
              <TextField select size="small" label="What it is" value={form.kind} onChange={set('kind')}>
                {Object.entries(PLACE_KINDS).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
              </TextField>
              <TextField select size="small" label="Department" value={form.department} onChange={set('department')}>
                <MenuItem value="">None</MenuItem>
                {[...new Set([...departments, form.department].filter(Boolean))].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
              </TextField>
            </Box>
          </>
        )}
        <Box>
          <Typography variant="subtitle2">Documents used here</Typography>
          <Typography variant="caption" color="text.secondary">The QR code always leads to the current version.</Typography>
          {form.documents.map((d) => (
            <Box key={d.docNumber} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>{d.title || 'Protected document'}</Typography>
                <Typography variant="caption" color={d.state === 'NONE' ? 'error' : 'text.secondary'}>{d.docNumber} · {placeDocText(d)}</Typography>
              </Box>
              {d.id && <Button size="small" onClick={() => onOpenDoc(d.id)}>Open</Button>}
              {canEdit && <Button size="small" color="error" onClick={() => setForm((f) => ({ ...f, documents: f.documents.filter((x) => x !== d) }))}>Remove</Button>}
            </Box>
          ))}
          {canEdit && <Box sx={{ mt: 1.5 }}><DocumentPicker label="Add a document" value={null} onChange={addDoc} /></Box>}
        </Box>
        {canEdit && place?.id && <FormControlLabel control={<Switch size="small" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />} label={<Typography variant="body2">In use</Typography>} />}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {canEdit && place?.id && <Button onClick={label} disabled={busy}>QR code to print</Button>}
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose} disabled={busy}>{canEdit ? 'Cancel' : 'Close'}</Button>
        {canEdit && <Button variant="contained" onClick={save} disabled={busy || !form.name.trim()}>Save</Button>}
      </DialogActions>
    </Dialog>
  );
};

/** Rooms, lines and equipment with the documents used there. */
const PlacesPanel = ({ canEdit, onOpenDoc, onChanged }) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [chosen, setChosen] = useState(null);
  const load = useCallback(() => getPlacesApi().then(({ data }) => setRows(data?.data || []))
    .catch((err) => setError(err.response?.data?.message || 'The places could not be loaded.')).finally(() => setLoading(false)), []);
  useEffect(() => { load(); }, [load]);
  const found = rows.filter((r) => [r.name, r.department, ...r.documents.flatMap((d) => [d.docNumber, d.title])].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const columns = [
    { field: 'name', headerName: 'Place', minWidth: 220, renderCell: (r) => (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Typography variant="body2" fontWeight={600}>{r.name}</Typography>{!r.active && <Chip size="small" label="Not in use" />}</Box>) },
    { field: 'kind', headerName: 'What it is', minWidth: 100, renderCell: (r) => <Typography variant="body2">{PLACE_KINDS[r.kind]}</Typography> },
    { field: 'department', headerName: 'Department', minWidth: 130, renderCell: (r) => <Typography variant="body2">{r.department || '—'}</Typography> },
    { field: 'documents', headerName: 'Documents', minWidth: 260, renderCell: (r) => (
      <Box>
        <Typography variant="body2" noWrap sx={{ maxWidth: 380 }}>{r.documents.map((d) => d.title || d.docNumber).join(', ') || '—'}</Typography>
        {r.documents.some((d) => d.state === 'NONE') && <Typography variant="caption" color="error">Has a document that is no longer in use</Typography>}
      </Box>) },
  ];
  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid', borderColor: UI.hairline }}>
          <TextField size="small" placeholder="Search places and documents…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} sx={{ width: { xs: '100%', sm: 320 } }}
                     InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <Box sx={{ flex: 1 }} />
          {canEdit && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setChosen({ ...NEW })}>Add place</Button>}
        </Box>
        <Box sx={{ '& > .MuiPaper-root': { border: 'none', boxShadow: 'none', borderRadius: 0 } }}>
          <DataTable columns={columns} loading={loading} totalCount={found.length} rows={found.slice(page * size, (page + 1) * size)} page={page} rowsPerPage={size}
                     onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(+e.target.value); setPage(0); }} onRowClick={setChosen}
                     emptyContent={<EmptyState icon={<PlaceIcon />} title="No places" text="Add rooms, lines and equipment. Each gets a QR code that leads to its current documents." />} />
        </Box>
      </Card>
      <PlaceDialog place={chosen} canEdit={canEdit} onClose={() => setChosen(null)} onOpenDoc={(id) => { setChosen(null); onOpenDoc(id); }}
                   onSaved={(text) => { setChosen(null); load(); onChanged(text); }} />
    </>
  );
};

export default PlacesPanel;
