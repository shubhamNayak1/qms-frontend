import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import {
  askForCopyApi, closeCopyApi, getCopyHistoryApi, getCopyReceiptApi, getDmsPeopleApi, issueCopyApi, openCopyApi, receiveCopyApi,
  recallCopyApi, replaceCopyApi, reprintCopyApi, saveDocumentDownload, transferCopyApi,
} from '../../api/dmsApi';
import { listDepartmentsApi } from '../../api/orgApi';
import { blobErrorMessage, formatDate } from '../../utils/helpers';
import { useAuth } from '../../store/AuthContext';
import PeoplePicker from './PeoplePicker';
import { fmtDocDate } from './DmsViews';

export const COPY_TYPES = [
  { value: 'CONTROLLED', label: 'Controlled copy', help: 'For work. It is recalled when a new version is effective.' },
  { value: 'REFERENCE',  label: 'Reference copy',  help: 'To look something up, until a last day.' },
  { value: 'DISPLAY',    label: 'Display copy',    help: 'To put up on a board.' },
  { value: 'MASTER',     label: 'Master copy',     help: 'A print of the approved original, for the archive.' },
  { value: 'CERTIFIED',  label: 'Certified true copy', help: 'For an authority or a customer. You compare it with the original and sign for it. A new version does not recall it.' },
];
const STATEMENT = 'I compared this copy with the approved original in the document management system. It is a true and complete copy.';
export const copyTypeLabel = (t) => COPY_TYPES.find((c) => c.value === t)?.label || t;

const STATUS = {
  ISSUED:    { label: 'In use',    bg: '#D1FAE5', fg: '#065F46' },
  RECALLED:  { label: 'Recalled',  bg: '#FEE2E2', fg: '#991B1B' },
  RETURNED:  { label: 'Returned',  bg: '#F3F4F6', fg: '#374151' },
  DESTROYED: { label: 'Destroyed', bg: '#F3F4F6', fg: '#374151' },
  LOST:      { label: 'Lost',      bg: '#FEF3C7', fg: '#92400E' },
  VOID:      { label: 'Void',      bg: '#F3F4F6', fg: '#6B7280' },
};
const OUTCOMES = [['RETURNED', 'Returned'], ['DESTROYED', 'Destroyed'], ['LOST', 'Lost'], ['VOID', 'Void (never used, for example misprinted)']];

export const CopyChip = ({ copy }) => {
  const m = STATUS[copy.status] || STATUS.VOID;
  return <Chip size="small" label={copy.overdue ? 'Overdue' : m.label} sx={{ bgcolor: m.bg, color: m.fg, fontWeight: 600, borderRadius: 1 }} />;
};

export const placeOf = (c) => [c.custodianName, c.department, c.location].filter(Boolean).join(', ');

const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };

/** Runs a save, shows its error, and closes the dialog when it worked. */
const useSave = (open) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) setError(null); }, [open]);
  const run = async (work) => {
    setBusy(true); setError(null);
    try { await work(); } catch (err) { setError(await blobErrorMessage(err, 'This was not saved.')); } finally { setBusy(false); }
  };
  return { busy, error, run };
};

const Shell = ({ open, title, subtitle, onClose, busy, error, ok, okLabel, onOk, children }) => (
  <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
    <DialogTitle sx={{ fontWeight: 700, pb: subtitle ? 0.5 : 2 }}>{title}</DialogTitle>
    {subtitle && <Typography variant="caption" color="text.secondary" sx={{ px: 3, pb: 1.5 }}>{subtitle}</Typography>}
    <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
      {error && <Alert severity="error">{error}</Alert>}
      {children}
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={busy}>Cancel</Button>
      <Button variant="contained" onClick={onOk} disabled={busy || !ok} startIcon={busy ? <CircularProgress size={16} /> : undefined}>{okLabel}</Button>
    </DialogActions>
  </Dialog>
);

const NOBODY = { person: null, custodianName: '', department: '', location: '' };
const keeperBody = (k) => ({
  custodianId: k.person?.id, custodianName: k.person ? undefined : k.custodianName.trim(),
  department: k.department.trim(), location: k.location.trim(),
});
const hasKeeper = (k) => !!(k.person || k.custodianName.trim() || k.department.trim() || k.location.trim());

const KeeperFields = ({ value, onChange, open, onlyUsers }) => {
  const [people, setPeople] = useState([]);
  const [departments, setDepartments] = useState([]);
  useEffect(() => {
    if (!open) return;
    getDmsPeopleApi().then(({ data }) => setPeople(data?.data || [])).catch(() => setPeople([]));
    listDepartmentsApi().then(({ data }) => setDepartments((data?.data || []).map((d) => d.name).filter(Boolean))).catch(() => {});
  }, [open]);
  const set = (patch) => onChange({ ...value, ...patch });
  const names = value.department && !departments.includes(value.department) ? [value.department, ...departments] : departments;
  return (
    <>
      <PeoplePicker options={people} value={value.person} label="Keeper" required={onlyUsers}
                    onChange={(p) => set({ person: p, department: p?.department || value.department })}
                    helperText={onlyUsers ? 'Opens the copy in the DMS.' : 'The user who looks after the copy and is told about a recall.'} />
      {!onlyUsers && !value.person && (
        <TextField label="Or a name, if the keeper is not a user" size="small" value={value.custodianName}
                   onChange={(e) => set({ custodianName: e.target.value })} inputProps={{ maxLength: 150 }} />
      )}
      <TextField select label="Department" size="small" value={value.department} onChange={(e) => set({ department: e.target.value })}>
        <MenuItem value="">None</MenuItem>
        {names.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
      </TextField>
      <TextField label="Location" size="small" value={value.location} onChange={(e) => set({ location: e.target.value })}
                 inputProps={{ maxLength: 150 }} helperText="Room, line, equipment or board" />
    </>
  );
};

/** `doc`: { id, docNumber, version }. `request`: a copy request to answer, optional. */
export const IssueCopyDialog = ({ open, doc, request, onClose, onDone }) => {
  const { hasPermission } = useAuth();
  const [f, setF] = useState({ type: 'CONTROLLED', medium: 'PRINTED', quantity: 1, reason: '', expiresOn: '', statement: STATEMENT });
  const [keeper, setKeeper] = useState(NOBODY);
  const { busy, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setF({ type: 'CONTROLLED', medium: 'PRINTED', quantity: request?.quantity || 1, reason: request?.reason || '', expiresOn: '', statement: STATEMENT });
    setKeeper(request ? { person: { id: request.requestedById, name: request.requestedByName }, custodianName: '',
      department: request.department || '', location: request.location || '' } : NOBODY);
  }, [open, request]);
  if (!doc) return null;
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }));
  const electronic = f.medium === 'ELECTRONIC';
  const count = Number(f.quantity);
  const ok = f.reason.trim() && (electronic ? keeper.person : hasKeeper(keeper) && count >= 1 && count <= 25)
    && (f.type !== 'REFERENCE' || f.expiresOn) && (f.type !== 'CERTIFIED' || f.statement.trim());
  const ref = `${doc.docNumber} v${doc.version}`;
  return (
    <Shell open={open} title="Issue copy" subtitle={ref} onClose={onClose} busy={busy} error={error} ok={ok}
           okLabel={electronic || count === 1 ? 'Issue copy' : `Issue ${count || ''} copies`}
           onOk={() => run(async () => {
             const res = await issueCopyApi(doc.id, {
               type: f.type, medium: f.medium, quantity: electronic ? 1 : count, keeper: keeperBody(keeper),
               reason: f.reason.trim(), expiresOn: f.type === 'REFERENCE' ? f.expiresOn : undefined, requestId: request?.id,
               statement: f.type === 'CERTIFIED' ? f.statement.trim() : undefined,
             }, ref);
             if (!electronic) saveDocumentDownload(res, `${doc.docNumber}_copy.pdf`);
             onDone?.(electronic ? `Copy issued to ${keeper.person.name}.` : 'Copy issued. Print the downloaded file.');
             onClose();
           })}>
      <TextField select label="Type of copy" size="small" value={f.type} onChange={set('type')}
                 helperText={COPY_TYPES.find((c) => c.value === f.type)?.help}>
        {COPY_TYPES.filter((c) => c.value !== 'CERTIFIED' || hasPermission('DMS_CERTIFY')).map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
      </TextField>
      <TextField select label="Printed or electronic" size="small" value={f.medium} onChange={set('medium')}>
        <MenuItem value="PRINTED">Printed</MenuItem>
        <MenuItem value="ELECTRONIC">Electronic, opened in the DMS</MenuItem>
      </TextField>
      {!electronic && (
        <TextField label="Number of copies" type="number" size="small" value={f.quantity} onChange={set('quantity')}
                   inputProps={{ min: 1, max: 25 }} helperText="Each one gets its own number." />
      )}
      {f.type === 'REFERENCE' && (
        <TextField label="Last day" type="date" size="small" required value={f.expiresOn} onChange={set('expiresOn')}
                   InputLabelProps={{ shrink: true }} inputProps={{ min: inDays(1) }} helperText="The copy is recalled after this day." />
      )}
      {f.type === 'CERTIFIED' && (
        <TextField label="What you certify" size="small" required multiline rows={3} value={f.statement} onChange={set('statement')} inputProps={{ maxLength: 500 }}
                   helperText="Printed on a last page with your name, the time and the fingerprint of the original." />
      )}
      <KeeperFields value={keeper} onChange={setKeeper} open={open} onlyUsers={electronic} />
      <TextField label="Reason" size="small" required multiline rows={2} value={f.reason} onChange={set('reason')} inputProps={{ maxLength: 1000 }} />
    </Shell>
  );
};

/** For people who can't issue copies themselves. */
export const AskCopyDialog = ({ open, doc, onClose, onDone }) => {
  const [f, setF] = useState({ quantity: 1, location: '', reason: '' });
  const { busy, error, run } = useSave(open);
  useEffect(() => { if (open) setF({ quantity: 1, location: '', reason: '' }); }, [open]);
  if (!doc) return null;
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }));
  const count = Number(f.quantity);
  const ref = `${doc.docNumber} v${doc.version}`;
  return (
    <Shell open={open} title="Ask for a controlled copy" subtitle={ref} onClose={onClose} busy={busy} error={error}
           ok={f.reason.trim() && count >= 1 && count <= 25} okLabel="Send request"
           onOk={() => run(async () => {
             await askForCopyApi(doc.id, { quantity: count, location: f.location.trim(), reason: f.reason.trim() }, ref);
             onDone?.('Request sent. You can follow it under Copies.');
             onClose();
           })}>
      <TextField label="Number of copies" type="number" size="small" value={f.quantity} onChange={set('quantity')} inputProps={{ min: 1, max: 25 }} />
      <TextField label="Where will it be used?" size="small" value={f.location} onChange={set('location')} inputProps={{ maxLength: 150 }}
                 helperText="Room, line, equipment or board" />
      <TextField label="Why do you need it?" size="small" required multiline rows={2} value={f.reason} onChange={set('reason')} inputProps={{ maxLength: 1000 }} />
    </Shell>
  );
};

const ACTIONS = {
  receive:  { button: 'Confirm receipt', title: 'Confirm receipt', ok: 'I have this copy', text: 'Confirm that you received this copy and look after it.' },
  close:    { button: 'Returned, destroyed…', title: 'What happened to the copy?', ok: 'Save', outcome: true, note: 'Remark' },
  replace:  { button: 'Replace', title: 'Replace copy', ok: 'Replace', outcome: true, outcomeLabel: 'What happened to the old copy?', note: 'Reason',
              text: 'The old copy is closed. The new one gets its own number and is linked to it.' },
  reprint:  { button: 'Print again', title: 'Print the same copy again', ok: 'Print again', note: 'Reason',
              text: 'For a spoiled or incomplete print. The copy keeps its number, and every page says which reprint it is. Destroy the bad pages. For a lost copy use Replace.' },
  transfer: { button: 'Hand over', title: 'Hand over copy', ok: 'Hand over', keeper: true, note: 'Reason' },
  recall:   { button: 'Recall', title: 'Recall copy', ok: 'Recall', date: true, note: 'Reason', text: 'The keeper is told to return or destroy the copy.' },
};

const CopyActionDialog = ({ action, copy, onClose, onDone }) => {
  const a = ACTIONS[action];
  const open = !!(a && copy);
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [keeper, setKeeper] = useState(NOBODY);
  const { busy, error, run } = useSave(open);
  useEffect(() => { if (open) { setOutcome(''); setNote(''); setDate(''); setKeeper(NOBODY); } }, [open, action]);
  if (!open) return null;
  const canVoid = copy.actions.includes('recall') || copy.actions.includes('replace') || copy.status === 'ISSUED';
  const save = () => run(async () => {
    const text = note.trim();
    if (action === 'receive') await receiveCopyApi(copy);
    if (action === 'close') await closeCopyApi(copy, { outcome, note: text });
    if (action === 'transfer') await transferCopyApi(copy, { keeper: keeperBody(keeper), reason: text });
    if (action === 'recall') await recallCopyApi(copy, { reason: text, returnBy: date || undefined });
    if (action === 'replace') {
      const res = await replaceCopyApi(copy, { outcome, reason: text });
      if (copy.medium === 'PRINTED') saveDocumentDownload(res, `${copy.docNumber}_copy.pdf`);
    }
    if (action === 'reprint') saveDocumentDownload(await reprintCopyApi(copy, { reason: text }), `${copy.docNumber}_copy.pdf`);
    onDone(action === 'replace' ? 'Copy replaced.' : action === 'reprint' ? 'The copy was printed again.' : 'Saved.');
    onClose();
  });
  return (
    <Shell open title={a.title} subtitle={`${copy.copyNumber}${placeOf(copy) ? ` · ${placeOf(copy)}` : ''}`} onClose={onClose} busy={busy} error={error}
           ok={(!a.outcome || outcome) && (!a.note || note.trim()) && (!a.keeper || hasKeeper(keeper))} okLabel={a.ok} onOk={save}>
      {a.text && <Typography variant="body2">{a.text}</Typography>}
      {a.outcome && (
        <TextField select required size="small" label={a.outcomeLabel || 'Outcome'} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {OUTCOMES.filter(([v]) => v !== 'VOID' || canVoid).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
        </TextField>
      )}
      {a.keeper && <KeeperFields value={keeper} onChange={setKeeper} open onlyUsers={copy.medium === 'ELECTRONIC'} />}
      {a.date && (
        <TextField type="date" size="small" label="Return by (optional)" InputLabelProps={{ shrink: true }} value={date}
                   onChange={(e) => setDate(e.target.value)} inputProps={{ min: inDays(0) }} helperText="Empty: the usual number of days" />
      )}
      {a.note && <TextField required multiline rows={2} size="small" label={a.note} value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} />}
    </Shell>
  );
};

const STEPS = { ISSUED: 'Issued', OPENED: 'Opened', RECEIVED: 'Received', TRANSFERRED: 'Handed over', RECALLED: 'Recalled', REPLACED: 'Replaced', REPRINTED: 'Printed again',
  RETURNED: 'Returned', DESTROYED: 'Destroyed', LOST: 'Lost', VOID: 'Void' };

const RECEIPTS = ['ISSUED', 'TRANSFERRED', 'RETURNED', 'DESTROYED', 'LOST', 'VOID'];   // steps with a paper to sign

/** One copy with its history and what can be done with it. */
export const CopyDialog = ({ copy, onClose, onChanged, onOpenDoc }) => {
  const [steps, setSteps] = useState(null);
  const [action, setAction] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setSteps(null); setError(null); setAction(null);
    if (copy) getCopyHistoryApi(copy.id).then(({ data }) => setSteps(data?.data || [])).catch(() => setSteps([]));
  }, [copy]);
  if (!copy) return null;
  const openFile = async () => {
    setError(null);
    try { saveDocumentDownload(await openCopyApi(copy.id), 'copy.pdf'); } catch (err) { setError(await blobErrorMessage(err, 'The copy could not be opened.')); }
  };
  const print = async (s) => {
    setError(null);
    try { saveDocumentDownload(await getCopyReceiptApi(copy.id, s.id), 'receipt.pdf'); } catch (err) { setError(await blobErrorMessage(err, 'The receipt could not be made.')); }
  };
  const facts = [
    ['Document', `${copy.docNumber} v${copy.version} · ${copy.title}`],
    ['Type', `${copyTypeLabel(copy.type)}, ${copy.medium === 'PRINTED' ? 'printed' : 'electronic'}`],
    ['Keeper and place', placeOf(copy)],
    ['Received', copy.receivedAt && formatDate(copy.receivedAt)],
    ['Reason', copy.reason], ['Certified', copy.statement], ['Reprints', copy.printCount > 1 && copy.printCount - 1],
    ['Valid until', copy.expiresOn && fmtDocDate(copy.expiresOn)],
    ['Return by', copy.status === 'RECALLED' && fmtDocDate(copy.returnBy)],
    ['Replaces', copy.replaces], ['Replaced by', copy.replacedBy],
  ].filter(([, v]) => v);
  return (
    <>
      <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>{copy.copyNumber} <CopyChip copy={copy} /></DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {copy.status === 'RECALLED' && <Alert severity="warning" sx={{ mb: 2 }}>Must not be used any more. {copy.recallReason}.</Alert>}
          {facts.map(([k, v]) => (
            <Box key={k} sx={{ display: 'flex', gap: 1.5, py: 0.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ minWidth: 130, flexShrink: 0 }}>{k}</Typography>
              <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{v}</Typography>
            </Box>
          ))}
          <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>History</Typography>
          {!steps ? <CircularProgress size={18} /> : steps.map((s) => (
            <Box key={s.id} sx={{ py: 0.75, borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 1, alignItems: 'center' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2"><strong>{STEPS[s.action] || s.action}</strong>{s.note ? `: ${s.note}` : ''}</Typography>
                <Typography variant="caption" color="text.secondary">{formatDate(s.at)} · {s.byName}</Typography>
              </Box>
              {RECEIPTS.includes(s.action) && <Button size="small" onClick={() => print(s)} aria-label={`Receipt: ${STEPS[s.action]}`}>Receipt</Button>}
            </Box>
          ))}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5, flexWrap: 'wrap', gap: 1 }}>
          {onOpenDoc && <Button onClick={() => { onClose(); onOpenDoc(copy.documentId); }}>Open document</Button>}
          <Box sx={{ flex: 1 }} />
          {copy.actions.includes('open') && <Button variant="contained" onClick={openFile}>Open copy</Button>}
          {['receive', 'transfer', 'reprint', 'replace', 'recall', 'close'].filter((k) => copy.actions.includes(k)).map((k) => (
            <Button key={k} variant={k === 'receive' ? 'contained' : 'outlined'} onClick={() => setAction(k)}>{ACTIONS[k].button}</Button>
          ))}
          <Button onClick={onClose}>Close</Button>
        </DialogActions>
      </Dialog>
      <CopyActionDialog action={action} copy={copy} onClose={() => setAction(null)} onDone={(text) => { onClose(); onChanged(text); }} />
    </>
  );
};

/** Copies of one document (in the drawer). */
export const CopyTable = ({ copies, onOpen }) => (
  <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1.5 }}>
    <Table size="small">
      <TableHead>
        <TableRow>
          {['Copy', 'Keeper and place', 'Issued', 'Status'].map((h) => (
            <TableCell key={h} sx={{ fontWeight: 600, bgcolor: 'grey.50', whiteSpace: 'nowrap' }}>{h}</TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {copies.map((c) => (
          <TableRow key={c.id} hover onClick={() => onOpen(c)} sx={{ cursor: 'pointer' }}>
            <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600, whiteSpace: 'nowrap' }}>{c.copyNumber.split('/').pop()}</TableCell>
            <TableCell>{placeOf(c) || '—'}</TableCell>
            <TableCell>{formatDate(c.issuedAt)}</TableCell>
            <TableCell><CopyChip copy={c} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </TableContainer>
);
