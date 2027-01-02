import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Divider, Drawer, Grid, IconButton, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import { Close as CloseIcon, Edit as EditIcon, PictureAsPdf as PdfIcon, AttachFile as FileIcon, Add as AddIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../store/AuthContext';
import { ROUTES } from '../../../utils/constants';
import { blobErrorMessage, formatDate, formatDateTime } from '../../../utils/helpers';
import { downloadBlob } from '../../../api/qmsReportsApi';
import { ATTACHMENT_ACCEPT, attachmentProblem } from '../qmsConstants';
import {
  addRegisterFileApi, getRegisterFileApi, getRegisterHistoryApi, getRegisterPdfApi, listRegisterApi, listRegisterFilesApi, postRegisterApi,
} from '../../../api/registersApi';
import { COLLECTED, statusColor, words } from './registerConfig';
import RegisterForm from './RegisterForm';
import TrendChart from './TrendChart';

const call = (v, ...args) => (typeof v === 'function' ? v(...args) : v);
const rowsOf = ({ data }) => data?.data || [];
const labelIn = (f, row, v) => (f?.options ? call(f.options, row).find((o) => o.value === v)?.label : null);

export const cellText = (f, row, field) => {
  const v = row[f.name];
  if (v == null || v === '') return '';
  if (f.type === 'time') return formatDateTime(v);
  if (f.type === 'date') return formatDate(v);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return labelIn(field, row, v) || words(v);
};

const Block = ({ title, action, children }) => (
  <Box sx={{ mt: 3 }}>
    <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
      <Typography variant="subtitle2" fontWeight={700} sx={{ flex: 1 }}>{title}</Typography>{action}
    </Stack>
    {children}
  </Box>
);

const Rows = ({ columns, rows, fields = [], actions }) => (
  <Box sx={{ overflowX: 'auto' }}>
    <Table size="small">
      <TableHead><TableRow>{columns.map((c) => <TableCell key={c.name}>{c.label}</TableCell>)}{actions && <TableCell />}</TableRow></TableHead>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            {columns.map((c) => (
              <TableCell key={c.name} sx={{ whiteSpace: 'pre-line', verticalAlign: 'top', fontWeight: c.bold ? 700 : 400 }}>
                {c.chip && r[c.name] ? <Chip size="small" label={words(r[c.name])} color={statusColor(r[c.name])} /> : cellText(c, r, fields.find((f) => f.name === c.name))}
              </TableCell>
            ))}
            {actions && <TableCell align="right" sx={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>{actions(r)}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Box>
);

/** One entry of a register: facts, tables, files and history, and everything that can be done with it. */
const RegisterDrawer = ({ reg, row, onClose, onChanged, onEdit }) => {
  const { canQms, user } = useAuth();
  const navigate = useNavigate();
  const [parts, setParts] = useState({});
  const [files, setFiles] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState(null);
  const [note, setNote] = useState(null);
  const id = row.id;
  const may = (right) => canQms(...(right || reg.right));
  const mayDo = (a) => (a.rights ? a.rights.some((r) => may(r)) : may(a.right));

  const load = useCallback(() => {
    const fail = (e) => setNote({ severity: 'error', text: e.response?.data?.message || 'Some data could not be loaded.' });
    (reg.parts || []).forEach((p) => listRegisterApi(p.url ? p.url({ id }) : `${reg.path}/${id}/${p.key}`)
      .then((r) => setParts((prev) => ({ ...prev, [p.key]: rowsOf(r) }))).catch(fail));
    listRegisterFilesApi(reg.key, id).then((r) => setFiles(rowsOf(r))).catch(fail);
    getRegisterHistoryApi(reg.key, id).then((r) => setHistory(rowsOf(r))).catch(fail);
  }, [reg, id]);
  useEffect(() => { load(); }, [load, row]);

  const done = (message) => { setForm(null); setNote(message || null); onChanged(); load(); };

  const act = (a) => setForm({
    title: call(a.title, row) || a.label, fields: a.fields || [], confirm: a.confirm, saveLabel: a.label, row,
    save: async (v) => {
      const { data } = await postRegisterApi(`${reg.path}/${id}/${a.path}`, { ...(a.fixed?.(row)), ...v }, `${a.label}: ${row[reg.number]}`);
      done(a.after?.(data?.data));
    },
  });

  const editPart = (p, item) => setForm({
    title: item ? 'Edit' : p.add, fields: p.fields, initial: item, editing: !!item, score: p.score, row,
    save: async (v) => {
      await postRegisterApi(`${reg.path}/${id}/${p.key}`, item ? { ...v, id: item.id } : v, `${item ? 'Change' : p.add}: ${row[reg.number]}`);
      done();
    },
  });

  const partRowActions = (p) => {
    const own = (p.rowActions || []).filter(mayDo);
    if (own.length) return (item) => own.filter((a) => a.when(item)).map((a) => (
      <Button key={a.label} size="small" onClick={() => setForm({
        title: a.title(item), fields: a.fields, saveLabel: a.label, row: item,
        save: async (v) => { const { data } = await postRegisterApi(a.url(item), v, `${a.label}: ${row[reg.number]}`); done(a.after?.(data?.data)); },
      })}>{a.label}</Button>
    ));
    if (p.edit && may(p.right) && (!p.canAdd || p.canAdd(row))) return (item) => (
      <Tooltip title="Edit"><IconButton size="small" aria-label="Edit row" onClick={() => editPart(p, item)}><EditIcon fontSize="small" /></IconButton></Tooltip>
    );
    return null;
  };

  const save = async (promise, name) => {
    try { const res = await promise; downloadBlob(res, name); }
    catch (e) { setNote({ severity: 'error', text: await blobErrorMessage(e, 'The file could not be opened.') }); }
  };

  const addFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = attachmentProblem(file);
    if (problem) { setNote({ severity: 'error', text: problem }); return; }
    try { await addRegisterFileApi(reg.key, id, file); done(); }
    catch (err) { setNote({ severity: 'error', text: err.response?.data?.message || 'The file was not saved.' }); }
  };

  const status = reg.status ? reg.status(row) : row.status;
  const own = (a) => a.notBy && row[a.notBy] === user?.id;
  const actions = (reg.actions || []).filter((a) => a.when(row) && mayDo(a));
  const facts = [...reg.fields.filter((f) => ![reg.number, reg.name, 'status', 'enabled'].includes(f.name)), ...(reg.facts || [])]
    .filter((f) => row[f.name] != null && row[f.name] !== '' && !f.hide?.(row));
  let collected = null;
  if (reg.collected && row.countsJson) { try { collected = JSON.parse(row.countsJson); } catch { /* nothing collected */ } }

  return (
    <Drawer anchor="right" open onClose={onClose} PaperProps={{ sx: { width: { xs: '100%', md: 760 }, p: { xs: 2, sm: 3 } } }}>
      <Stack direction="row" alignItems="flex-start" spacing={1}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">{row[reg.number]}</Typography>
          <Typography variant="h6" fontWeight={700} sx={{ wordBreak: 'break-word' }}>{row[reg.name]}</Typography>
          <Chip size="small" sx={{ mt: 0.5 }} label={words(status)} color={statusColor(status)} />
        </Box>
        <Tooltip title="Print as PDF"><IconButton aria-label="Print as PDF" onClick={() => save(getRegisterPdfApi(reg.key, id), `${row[reg.number]}.pdf`)}><PdfIcon /></IconButton></Tooltip>
        <IconButton aria-label="Close panel" onClick={onClose}><CloseIcon /></IconButton>
      </Stack>

      {(actions.length > 0 || (may() && reg.canEdit(row))) && (
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
          {actions.map((a) => (
            <Tooltip key={a.label} title={own(a) ? 'You prepared this, so someone else has to decide on it.' : ''}>
              <span><Button variant={call(a.secondary, row) ? 'outlined' : 'contained'} disabled={own(a)} onClick={() => act(a)}>{a.label}</Button></span>
            </Tooltip>
          ))}
          {may() && reg.canEdit(row) && <Button startIcon={<EditIcon />} onClick={onEdit}>Edit</Button>}
        </Stack>
      )}
      {reg.warn?.(row) && <Alert severity="warning" sx={{ mt: 2 }}>{reg.warn(row)}</Alert>}
      {note && <Alert severity={note.severity} onClose={() => setNote(null)} sx={{ mt: 2 }}>{note.text}</Alert>}

      <Divider sx={{ my: 2 }} />
      <Grid container spacing={1.5}>
        {facts.map((f) => (
          <Grid item key={f.name} xs={f.type === 'long' ? 12 : 6} sm={f.type === 'long' ? 12 : 4}>
            <Typography variant="caption" color="text.secondary" component="div">{f.label}</Typography>
            {f.type === 'capa'
              ? <Link component="button" variant="body2" onClick={() => navigate(`${ROUTES.QMS_CAPA}?record=${row[f.name]}`)}>Open the CAPA</Link>
              : <Typography variant="body2" sx={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>{cellText(f, row, f)}</Typography>}
          </Grid>
        ))}
      </Grid>

      {reg.chart && <Block title="Trend"><TrendChart rule={row} results={parts.results || []} /></Block>}

      {collected && (
        <Block title="Quality records of the period">
          {Object.keys(COLLECTED).filter((k) => Array.isArray(collected[k])).map((k) => (
            <Box key={k} sx={{ mb: 1.5 }}>
              <Typography variant="body2" fontWeight={600}>{COLLECTED[k]}: {collected[k].length}</Typography>
              {collected[k].map((r) => <Typography key={r.id} variant="body2" color="text.secondary" sx={{ pl: 1.5 }}>{[r.number, r.title, words(r.status)].filter(Boolean).join(' · ')}</Typography>)}
            </Box>
          ))}
        </Block>
      )}

      {(reg.parts || []).map((p) => {
        const rows = p.newestFirst ? [...(parts[p.key] || [])].reverse() : parts[p.key] || [];
        return (
          <Block key={p.key} title={`${p.title} (${rows.length})`}
                 action={p.add && may(p.right) && (!p.canAdd || p.canAdd(row)) && <Button size="small" startIcon={<AddIcon />} onClick={() => editPart(p)}>{p.add}</Button>}>
            {p.note && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>{p.note}</Typography>}
            {rows.length ? <Rows columns={p.columns} rows={rows} fields={p.fields} actions={partRowActions(p)} /> : <Typography variant="body2" color="text.secondary">None yet.</Typography>}
          </Block>
        );
      })}

      <Block title={`Files (${files.length})`} action={(may() || (reg.key === 'oot' && may(['OOT', 'RESULTS']))) && (
        <Button size="small" component="label" startIcon={<FileIcon />}>Add file<input hidden type="file" accept={ATTACHMENT_ACCEPT} onChange={addFile} /></Button>
      )}>
        {files.map((f) => (
          <Typography key={f.id} variant="body2">
            <Link component="button" variant="body2" onClick={() => save(getRegisterFileApi(f.id), f.fileName)}>{f.fileName}</Link>
            <Box component="span" sx={{ color: 'text.secondary' }}> · {f.uploadedBy} · {formatDateTime(f.uploadedAt)}</Box>
          </Typography>
        ))}
        {!files.length && <Typography variant="body2" color="text.secondary">None yet.</Typography>}
      </Block>

      <Block title="History">
        {history.map((h, i) => (
          <Typography key={i} variant="body2">{h.what} <Box component="span" sx={{ color: 'text.secondary' }}>· {h.who} · {formatDateTime(h.at)}</Box></Typography>
        ))}
      </Block>

      {form && <RegisterForm key={form.title} {...form} subtitle={`${row[reg.number]} · ${row[reg.name]}`} onSave={form.save} onClose={() => setForm(null)} />}
    </Drawer>
  );
};

export default RegisterDrawer;
