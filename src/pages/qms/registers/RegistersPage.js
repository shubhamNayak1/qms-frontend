import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, Chip, InputAdornment, MenuItem, TextField, Typography } from '@mui/material';
import { Add as AddIcon, Search as SearchIcon } from '@mui/icons-material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import DataTable from '../../../components/DataTable';
import ErrorAlert from '../../../components/ErrorAlert';
import { DueCell, EmptyState, Segmented, UI } from '../../../components/ui';
import { useAuth } from '../../../store/AuthContext';
import { ROUTES } from '../../../utils/constants';
import { getRegisterOverviewApi, listRegisterApi, postRegisterApi, putRegisterApi } from '../../../api/registersApi';
import { REGISTERS, statusColor, words } from './registerConfig';
import RegisterDrawer, { cellText } from './RegisterDrawer';
import RegisterForm from './RegisterForm';

const DONE = new Set(['CLOSED', 'RETIRED', 'DISQUALIFIED']);
const statusOf = (reg, r) => (reg.status ? reg.status(r) : r.status);
const daysLeft = (day) => Math.round((new Date(day) - new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))) / 864e5);

const RegisterPage = () => {
  const { key } = useParams();
  const reg = REGISTERS.find((r) => r.key === key) || REGISTERS[0];
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { canQms, isSuperAdmin } = useAuth();
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [form, setForm] = useState(null);   // { row? }

  const load = useCallback(async () => {
    setError(null);
    try { setRows((await listRegisterApi(reg.path)).data?.data || []); }
    catch (e) { setError(e.response?.data?.message || 'The list could not be loaded.'); }
    finally { setLoading(false); }
    getRegisterOverviewApi().then(({ data }) => setCounts(data?.data || {})).catch(() => {});
  }, [reg]);
  useEffect(() => { setRows([]); setLoading(true); setSearch(''); setStatus(''); setPage(0); load(); }, [load]);

  const found = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => (!status || statusOf(reg, r) === status)
      && (!q || reg.columns.some((c) => String(cellText(c, r)).toLowerCase().includes(q))));
  }, [rows, search, status, reg]);

  const openId = Number(params.get('record')) || null;
  const open = rows.find((r) => r.id === openId);
  const show = (id) => setParams(id ? { record: id } : {});

  const save = async (values) => {
    const row = form.row;
    const meaning = `${row ? 'Change' : 'New'} ${reg.one}${row ? `: ${row[reg.number]}` : ''}`;
    const { data } = row && reg.put ? await putRegisterApi(`${reg.path}/${row.id}`, values, meaning)
      : await postRegisterApi(reg.path, row ? { ...values, id: row.id } : values, meaning);
    setForm(null);
    await load();
    show(data?.data?.id);
  };

  const columns = reg.columns.map((c, i) => ({
    field: c.name, headerName: c.label,
    renderCell: (r) => {
      const v = c.name === 'status' ? statusOf(reg, r) : r[c.name];
      if (i === 0) return <Typography variant="body2" fontWeight={600} color="primary.main">{r[c.name]}</Typography>;
      if (c.chip) return v ? <Chip size="small" label={words(v)} color={statusColor(v)} /> : null;
      if (c.due) return v ? (DONE.has(statusOf(reg, r)) ? cellText(c, r) : <DueCell meta={{ deadline: v, daysLeft: daysLeft(v), overdue: daysLeft(v) < 0, open: true }} />) : '';
      return <Typography variant="body2" fontWeight={c.bold ? 700 : 400} sx={{ wordBreak: 'break-word' }}>{cellText(c, r, reg.fields.find((f) => f.name === c.name && f.name !== 'recallClass'))}</Typography>;
    },
  }));

  return (
    <Box>
      <PageHeader title={reg.label} subtitle={reg.intro}
                  breadcrumbs={[{ label: 'QMS', href: ROUTES.QMS_CAPA }, { label: 'Quality registers' }]}
                  action={!isSuperAdmin && canQms(...reg.right) && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setForm({})}>New {reg.one}</Button>} />
      <Box sx={{ mb: 2 }}>
        <Segmented ariaLabel="Register" value={reg.key} onChange={(k) => navigate(`${ROUTES.QMS_REGISTERS}/${k}`)}
                   options={REGISTERS.map((r) => { const c = counts[r.key.toUpperCase()]; return { value: r.key, label: r.label, count: c?.open, tone: c?.overdue ? 'alert' : undefined }; })} />
      </Box>
      {error && <ErrorAlert message={error} onRetry={load} />}
      <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', borderBottom: '1px solid', borderColor: UI.hairline }}>
          <TextField size="small" placeholder="Search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} sx={{ width: { xs: '100%', sm: 260 } }}
                     inputProps={{ 'aria-label': 'Search' }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <TextField select size="small" label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} sx={{ minWidth: 190 }}>
            <MenuItem value="">All</MenuItem>
            {reg.statuses.map((s) => <MenuItem key={s} value={s}>{words(s)}</MenuItem>)}
          </TextField>
        </Box>
        <DataTable columns={columns} rows={found.slice(page * size, (page + 1) * size)} loading={loading} totalCount={found.length} page={page} rowsPerPage={size}
                   onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}
                   onRowClick={(r) => show(r.id)} emptyMessage="Nothing here yet." />
      </Card>
      {open && <RegisterDrawer key={`${reg.key}${open.id}`} reg={reg} row={open} onClose={() => show(null)} onChanged={load} onEdit={() => setForm({ row: open })} />}
      {form && (
        <RegisterForm title={form.row ? `Edit ${form.row[reg.number]}` : `New ${reg.one}`} fields={reg.fields} row={form.row || {}} initial={form.row || {}} editing={!!form.row}
                      score={reg.score} saveLabel={form.row ? 'Save' : 'Create'} onSave={save} onClose={() => setForm(null)} />
      )}
    </Box>
  );
};

const RegistersPage = () => {
  const { key } = useParams();
  const navigate = useNavigate();
  if (!key || REGISTERS.some((r) => r.key === key)) return <RegisterPage />;
  return (
    <EmptyState title="This register does not exist" text={`There is no quality register at the address “${key}”.`}
                action={<Button variant="contained" onClick={() => navigate(ROUTES.QMS_REGISTERS)}>Open the quality registers</Button>} />
  );
};

export default RegistersPage;
