import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import {
  getAuditFindingsApi, addAuditFindingApi, changeAuditFindingApi, closeAuditFindingApi, voidAuditFindingApi, raiseCapaForFindingApi,
} from '../../api/auditApi';
import { delegationPeopleApi } from '../../api/delegationApi';
import PeoplePicker from '../dms/PeoplePicker';
import { useAuth } from '../../store/AuthContext';
import { formatDate } from '../../utils/helpers';

const SEVERITIES = {
  CRITICAL:    { label: 'Critical', color: 'error' },
  MAJOR:       { label: 'Major', color: 'warning' },
  MINOR:       { label: 'Minor', color: 'info' },
  OBSERVATION: { label: 'Observation', color: 'default' },
};
const today = () => new Date().toLocaleDateString('en-CA');
const messageOf = (e) => e.response?.data?.message || 'That did not work. Please try again.';

/** What is being found, how serious it is, who takes care and until when. */
const FindingForm = ({ finding, people, busy, onSave, onCancel }) => {
  const [form, setForm] = useState(() => (finding
    ? { severity: finding.severity, text: finding.text, owner: people.find((p) => p.id === finding.ownerId) || null, dueDate: finding.dueDate }
    : { severity: '', text: '', owner: null, dueDate: '' }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ready = form.severity && form.text.trim() && form.owner && form.dueDate;
  return (
    <Stack spacing={1.5} sx={{ p: 2, border: '1px solid', borderColor: 'primary.light', borderRadius: 2 }}>
      <TextField size="small" label="Finding" required multiline minRows={2} value={form.text} onChange={set('text')} />
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1.6fr 1fr' } }}>
        <TextField select size="small" label="Severity" required value={form.severity} onChange={set('severity')}>
          {Object.entries(SEVERITIES).map(([k, s]) => <MenuItem key={k} value={k}>{s.label}</MenuItem>)}
        </TextField>
        <PeoplePicker label="Owner" required options={people} value={form.owner} onChange={(owner) => setForm((f) => ({ ...f, owner }))} />
        <TextField size="small" type="date" label="Due date" required InputLabelProps={{ shrink: true }}
                   value={form.dueDate} onChange={set('dueDate')} />
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button size="small" onClick={onCancel}>Cancel</Button>
        <Button size="small" variant="contained" disabled={!ready || busy}
                onClick={() => onSave({ severity: form.severity, text: form.text.trim(), ownerId: form.owner.id, dueDate: form.dueDate })}>
          {finding ? 'Save changes' : 'Add finding'}
        </Button>
      </Box>
    </Stack>
  );
};

/** The findings of one audit. `canRecord`: may add, change and close them. */
const FindingsDialog = ({ audit, canRecord, onClose, onChanged }) => {
  const { hasProduct, canQms } = useAuth();
  const [rows, setRows] = useState(null);
  const [people, setPeople] = useState([]);
  const [editing, setEditing] = useState(null);   // 'new' or the id of a finding
  const [deciding, setDeciding] = useState(null); // { id, what: 'close' | 'void', text }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const auditId = audit?.id;
  const load = useCallback(() => getAuditFindingsApi(auditId)
    .then(({ data }) => setRows(data?.data || [])).catch((e) => { setRows([]); setError(messageOf(e)); }), [auditId]);
  useEffect(() => {
    if (!auditId) return;
    setRows(null); setEditing(null); setDeciding(null); setError(null);
    load();
    if (canRecord) {
      delegationPeopleApi().then(({ data }) => setPeople((data?.data || []).map((p) => ({ ...p, name: p.fullName })))).catch(() => {});
    }
  }, [auditId, canRecord, load]);

  const run = async (call) => {
    setBusy(true); setError(null);
    try { await call(); setEditing(null); setDeciding(null); await load(); onChanged(); }
    catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };

  const recording = canRecord && ['IN_PROGRESS', 'COMPLETED'].includes(audit?.status);
  const mayRaise = canRecord && hasProduct('QMS') && canQms('CAPA', 'CREATE');

  return (
    <Dialog open={!!audit} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        Findings
        <Typography variant="body2" color="text.secondary">{audit?.recordNumber} · {audit?.title}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {audit?.status === 'PLANNED' && <Alert severity="info" sx={{ mb: 2 }}>Findings can be recorded once the audit is started.</Alert>}
        {!rows && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}
        {rows?.length === 0 && editing !== 'new' && audit?.status !== 'PLANNED' && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>No findings recorded.</Typography>
        )}
        <Stack spacing={1.5}>
          {(rows || []).map((f) => (editing === f.id
            ? <FindingForm key={f.id} finding={f} people={people} busy={busy} onCancel={() => setEditing(null)} onSave={(d) => run(() => changeAuditFindingApi(f.id, d))} />
            : (
              <Box key={f.id} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2, opacity: f.status === 'VOID' ? 0.6 : 1 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
                  <Typography variant="body2" fontWeight={700}>{f.findingNo}</Typography>
                  <Chip size="small" label={SEVERITIES[f.severity]?.label || f.severity} color={SEVERITIES[f.severity]?.color} variant="outlined" />
                  <Chip size="small" label={{ OPEN: 'Open', CLOSED: 'Closed', VOID: 'Withdrawn' }[f.status]} color={f.status === 'CLOSED' ? 'success' : 'default'} />
                  {f.capaNumber && <Chip size="small" color="primary" variant="outlined" label={f.capaNumber} />}
                </Box>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{f.text}</Typography>
                <Typography variant="caption" component="div" sx={{ mt: 0.75 }} color={f.status === 'OPEN' && f.dueDate < today() ? 'error.main' : 'text.secondary'}>
                  Owner {f.ownerName} · due {formatDate(f.dueDate)}{f.status === 'OPEN' && f.dueDate < today() ? ' · overdue' : ''}
                </Typography>
                {f.outcome && (
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    {f.status === 'VOID' ? 'Withdrawn' : 'Closed'} by {f.decidedByName} on {formatDate(f.decidedAt)}: {f.outcome}
                  </Typography>
                )}
                {recording && f.status === 'OPEN' && deciding?.id !== f.id && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1, flexWrap: 'wrap' }}>
                    {mayRaise && !f.capaId && <Button size="small" disabled={busy} onClick={() => run(() => raiseCapaForFindingApi(f.id))}>Raise CAPA</Button>}
                    <Button size="small" onClick={() => setDeciding({ id: f.id, what: 'close', text: '' })}>Close</Button>
                    <Button size="small" onClick={() => setEditing(f.id)}>Edit</Button>
                    <Button size="small" color="error" onClick={() => setDeciding({ id: f.id, what: 'void', text: '' })}>Withdraw</Button>
                  </Box>
                )}
                {deciding?.id === f.id && (
                  <Stack spacing={1} sx={{ mt: 1.5 }}>
                    <TextField size="small" autoFocus required multiline label={deciding.what === 'close' ? 'What was done about it' : 'Why it is withdrawn'}
                               value={deciding.text} onChange={(e) => setDeciding((d) => ({ ...d, text: e.target.value }))} />
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                      <Button size="small" onClick={() => setDeciding(null)}>Cancel</Button>
                      <Button size="small" variant="contained" color={deciding.what === 'close' ? 'primary' : 'error'} disabled={busy || !deciding.text.trim()}
                              onClick={() => run(() => (deciding.what === 'close' ? closeAuditFindingApi : voidAuditFindingApi)(f.id, deciding.text.trim()))}>
                        {deciding.what === 'close' ? 'Close finding' : 'Withdraw finding'}
                      </Button>
                    </Box>
                  </Stack>
                )}
              </Box>
            )))}
          {editing === 'new' && <FindingForm people={people} busy={busy} onCancel={() => setEditing(null)} onSave={(d) => run(() => addAuditFindingApi(auditId, d))} />}
        </Stack>
        {recording && rows && editing !== 'new' && (
          <Button size="small" startIcon={<AddIcon />} sx={{ mt: 2 }} onClick={() => setEditing('new')}>Add finding</Button>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Done</Button></DialogActions>
    </Dialog>
  );
};

export default FindingsDialog;
