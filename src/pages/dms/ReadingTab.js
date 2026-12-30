import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Autocomplete, Box, Button, LinearProgress, MenuItem, TextField, Typography } from '@mui/material';
import { addReadingRuleApi, endReadingRuleApi, getDmsPeopleApi, getReadingApi } from '../../api/dmsApi';
import { listDepartmentsApi } from '../../api/orgApi';
import { listUserGroupsApi } from '../../api/userGroupApi';
import { formatDate } from '../../utils/helpers';
import PeoplePicker from './PeoplePicker';
import { fmtDocDate } from './DmsViews';

const KINDS = { PERSON: 'A person', DEPARTMENT: 'A department', GROUP: 'A group' };
const row = { display: 'flex', alignItems: 'center', gap: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' };

const State = ({ p }) => {
  const [text, color] = p.state === 'READ' ? [`Read ${formatDate(p.readAt)}`, 'success.main'] : p.state === 'LATE' ? [`Overdue since ${fmtDocDate(p.dueOn)}`, 'error.main']
    : p.state === 'NO_ACCESS' ? ['May not open this document', 'warning.main'] : [`Due ${fmtDocDate(p.dueOn)}`, 'text.secondary'];
  return <Typography variant="body2" sx={{ color }} noWrap>{text}</Typography>;
};

/** Who must read this version, how far they are, and who opened it. */
const ReadingTab = ({ doc, readers, onChanged }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null);     // the entry being added
  const [ending, setEnding] = useState(null);
  const [reason, setReason] = useState('');
  const [options, setOptions] = useState({ people: [], groups: [], departments: [] });

  const load = useCallback(() => getReadingApi(doc.id).then((r) => setData(r.data?.data)).catch(() => setData({ rules: [], people: [] })), [doc.id]);
  useEffect(() => { load(); }, [load]);
  const startAdding = () => {
    setForm({ kind: 'DEPARTMENT', target: null, days: 14 });
    const get = (call, key, map = (x) => x) => call().then((r) => setOptions((o) => ({ ...o, [key]: map(r.data?.data || []) }))).catch(() => {});
    get(getDmsPeopleApi, 'people');
    get(listUserGroupsApi, 'groups', (l) => l.map((g) => ({ id: g.id, name: g.name })));
    get(listDepartmentsApi, 'departments', (l) => l.map((d) => ({ id: d.name, name: d.name })));
  };
  const run = async (work, text) => {
    setBusy(true); setError(null);
    try { setData((await work()).data?.data); setForm(null); setEnding(null); onChanged(text); }
    catch (err) { setError(err.response?.data?.message || 'This was not saved.'); } finally { setBusy(false); }
  };
  const add = () => run(() => addReadingRuleApi(doc.id, { kind: form.kind, days: Number(form.days),
    ...(form.kind === 'DEPARTMENT' ? { department: form.target.name } : { targetId: form.target.id }) }), `${form.target.name} must read this document.`);

  const people = data?.people || [];
  const asked = people.filter((p) => p.state !== 'NO_ACCESS');
  const read = asked.filter((p) => p.state === 'READ').length;
  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Typography variant="subtitle2">Must read every version</Typography>
        {data && !data.rules.length && <Typography variant="body2" color="text.secondary">Nobody was chosen.</Typography>}
        {(data?.rules || []).map((r) => (
          <Box key={r.id}>
            <Box sx={row}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2">{r.name}{r.kind !== 'PERSON' ? ` (${r.kind === 'GROUP' ? 'group' : 'department'})` : ''}</Typography>
                <Typography variant="caption" color="text.secondary">Within {r.days} day{r.days === 1 ? '' : 's'}</Typography>
              </Box>
              {data.mayEdit && <Button size="small" color="error" onClick={() => { setEnding(r.id); setReason(''); }}>End</Button>}
            </Box>
            {ending === r.id && (
              <Box sx={{ display: 'flex', gap: 1, my: 1 }}>
                <TextField size="small" fullWidth required autoFocus label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                <Button size="small" variant="contained" color="error" disabled={busy || !reason.trim()} sx={{ whiteSpace: 'nowrap' }}
                        onClick={() => run(() => endReadingRuleApi(doc.id, r.id, reason.trim()), `${r.name} need not read this document any more.`)}>Take off</Button>
              </Box>
            )}
          </Box>
        ))}
        {data?.mayEdit && (form ? (
          <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5 }}>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 130px' }}>
              <TextField select size="small" label="Who" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value, target: null }))}>
                {Object.entries(KINDS).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
              </TextField>
              <TextField size="small" type="number" label="Days to read it" value={form.days} onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))} inputProps={{ min: 1, max: 180 }} />
            </Box>
            {form.kind === 'PERSON'
              ? <PeoplePicker label="Person" required options={options.people} value={form.target} onChange={(target) => setForm((f) => ({ ...f, target }))} />
              : <Autocomplete key={form.kind} size="small" options={form.kind === 'GROUP' ? options.groups : options.departments} value={form.target}
                              onChange={(_, target) => setForm((f) => ({ ...f, target }))} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id}
                              renderInput={(p) => <TextField {...p} required label={form.kind === 'GROUP' ? 'Group' : 'Department'} />} />}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
              <Button size="small" variant="contained" onClick={add} disabled={busy || !form.target || !(form.days >= 1 && form.days <= 180)}>Add</Button>
            </Box>
          </Box>
        ) : <Button size="small" variant="outlined" sx={{ mt: 1 }} onClick={startAdding}>Add readers</Button>)}
      </Box>

      {people.length > 0 && (
        <Box>
          <Typography variant="subtitle2">{read} of {asked.length} confirmed reading v{doc.version}</Typography>
          <LinearProgress variant="determinate" color="success" value={asked.length ? (100 * read) / asked.length : 0} sx={{ my: 1, height: 6, borderRadius: 3 }} aria-label="Reading progress" />
          {people.map((p) => (
            <Box key={`${p.userId}${p.state}`} sx={row}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>{p.name}</Typography>
                {p.department && <Typography variant="caption" color="text.secondary">{p.department}</Typography>}
              </Box>
              <State p={p} />
            </Box>
          ))}
        </Box>
      )}

      <Box>
        <Typography variant="subtitle2">Opened or downloaded by</Typography>
        {!readers.length && <Typography variant="body2" color="text.secondary">Nobody yet.</Typography>}
        {readers.map((r) => (
          <Box key={r.username} sx={row}>
            <Typography variant="body2" sx={{ flex: 1 }} noWrap>{r.username}</Typography>
            <Box sx={{ textAlign: 'right' }}>
              <Typography variant="body2">{formatDate(r.lastDownloadedAt)}</Typography>
              {(doc.isControlled || r.acknowledgedAt) && (
                <Typography variant="caption" color={r.acknowledgedAt ? 'success.main' : 'text.secondary'}>{r.acknowledgedAt ? `Confirmed ${formatDate(r.acknowledgedAt)}` : 'Not confirmed'}</Typography>
              )}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default ReadingTab;
