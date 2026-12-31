import React, { useCallback, useEffect, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import { ExpandMore as ExpandMoreIcon, Add as AddIcon, Close as CloseIcon } from '@mui/icons-material';
import PeoplePicker from '../dms/PeoplePicker';
import FishboneDiagram, { VECTORS } from './FishboneDiagram';
import { formatDate, formatDateTime } from '../../utils/helpers';
import { completeInvestigationApi, getInvestigationApi, getInvestigatorsApi, saveInvestigationApi } from '../../api/investigationApi';

const lines = (text) => (text || '').split('\n').map((s) => s.trim()).filter(Boolean);

const InvestigationDialog = ({ inv, slug, recordId, problem, onClose, onSaved }) => {
  const [people, setPeople] = useState([]);
  const [lead, setLead] = useState(inv.leadId ? { id: inv.leadId, name: inv.leadName } : null);
  const [team, setTeam] = useState(inv.team);
  const [causes, setCauses] = useState(() => Object.fromEntries(VECTORS.map(([k]) => [k, (inv.causes[k] || []).join('\n')])));
  const [whys, setWhys] = useState(inv.whys.length ? inv.whys : ['']);
  const [rootCause, setRootCause] = useState(inv.rootCause || '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (inv.mayStaff) getInvestigatorsApi().then(({ data }) => setPeople(data?.data || [])).catch(() => {}); }, [inv.mayStaff]);

  const drawn = Object.fromEntries(VECTORS.map(([k]) => [k, lines(causes[k])]));
  const save = async () => {
    if (!lead) { setError('Choose who leads the investigation.'); return; }
    setBusy(true); setError(null);
    try {
      await saveInvestigationApi(slug, recordId, { leadId: lead.id, team: team.map(({ id, name, role }) => ({ id, name, role })), causes: drawn, whys, rootCause });
      onSaved();
    } catch (e) { setError(e.response?.data?.message || 'The investigation was not saved.'); setBusy(false); }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Investigation</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          {inv.mayStaff && (
            <>
              <Grid item xs={12} sm={5}><PeoplePicker label="Lead investigator" required options={people} value={lead} onChange={setLead} /></Grid>
              <Grid item xs={12} sm={7}><PeoplePicker label="Team" multiple options={people.filter((p) => p.id !== lead?.id)} value={team}
                                                      onChange={(v) => setTeam(v.map((p) => ({ ...p, role: p.role || p.department || '' })))} /></Grid>
              {team.map((m) => (
                <Grid item xs={12} sm={6} key={m.id}>
                  <TextField size="small" fullWidth label={`Role of ${m.name}`} value={m.role || ''} inputProps={{ maxLength: 100 }}
                             onChange={(e) => setTeam(team.map((x) => (x.id === m.id ? { ...x, role: e.target.value } : x)))} />
                </Grid>
              ))}
            </>
          )}
          <Grid item xs={12}><Typography variant="subtitle2" fontWeight={700}>Cause-and-effect diagram (fishbone)</Typography>
            <Typography variant="caption" color="text.secondary">One possible cause per line.</Typography></Grid>
          {VECTORS.map(([k, label]) => (
            <Grid item xs={12} sm={4} key={k}><TextField size="small" fullWidth multiline minRows={2} label={label} value={causes[k]} onChange={(e) => setCauses({ ...causes, [k]: e.target.value })} /></Grid>
          ))}
          <Grid item xs={12}><FishboneDiagram causes={drawn} problem={problem} /></Grid>
          <Grid item xs={12}><Typography variant="subtitle2" fontWeight={700}>5-Why</Typography></Grid>
          {whys.map((w, i) => (
            <Grid item xs={12} key={i}>
              <Stack direction="row" spacing={1}>
                <TextField size="small" fullWidth label={i === 0 ? '1. Why did it happen?' : `${i + 1}. Why is that?`} value={w} disabled={i > 0 && !whys[i - 1].trim()}
                           onChange={(e) => setWhys(whys.map((x, n) => (n === i ? e.target.value : x)))} />
                {i > 0 && i === whys.length - 1 && <Tooltip title="Take away"><IconButton aria-label="Take away the last why" onClick={() => setWhys(whys.slice(0, -1))}><CloseIcon fontSize="small" /></IconButton></Tooltip>}
              </Stack>
            </Grid>
          ))}
          {whys.length < 5 && <Grid item xs={12}><Button size="small" startIcon={<AddIcon />} disabled={!whys[whys.length - 1].trim()} onClick={() => setWhys([...whys, ''])}>Ask why again</Button></Grid>}
          <Grid item xs={12}><TextField fullWidth multiline minRows={3} label="Root cause" value={rootCause} onChange={(e) => setRootCause(e.target.value)}
                                        helperText="Taken over when a CAPA is raised from this record." /></Grid>
        </Grid>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={save} disabled={busy}>Save</Button></DialogActions>
    </Dialog>
  );
};

/** Team, fishbone, 5-Why and root cause of a record. */
const InvestigationSection = ({ slug, recordId, status, problem }) => {
  const [inv, setInv] = useState(null);
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    getInvestigationApi(slug, recordId).then(({ data }) => setInv(data?.data)).catch((e) => setError(e.response?.data?.message || 'The investigation could not be loaded.'));
  }, [slug, recordId]);
  useEffect(() => { load(); }, [load, status]);

  if (!inv && !error) return null;
  if (inv && !inv.id && !inv.mayStaff && !inv.needed) return null;

  const finish = async () => {
    setError(null);
    try { await completeInvestigationApi(slug, recordId); load(); } catch (e) { setError(e.response?.data?.message || 'The investigation could not be finished.'); }
  };

  return (
    <Accordion disableGutters elevation={0} defaultExpanded={!!inv?.id || !!inv?.needed}
               sx={{ '&:before': { display: 'none' }, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, mb: 1.5 }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="body2" fontWeight={700} sx={{ mr: 1 }}>Investigation</Typography>
        {inv?.id && <Chip size="small" color={inv.completedAt ? 'success' : inv.late ? 'error' : 'info'}
                          label={inv.completedAt ? 'Finished' : `${inv.late ? 'Late, was due' : 'Due'} ${formatDate(inv.dueOn)}`} />}
      </AccordionSummary>
      <AccordionDetails>
        {error && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError(null)}>{error}</Alert>}
        {inv && !inv.id && (
          <>
            {inv.needed && <Alert severity="warning" sx={{ mb: 1.5 }}>A major or critical deviation needs a formal investigation.</Alert>}
            {inv.mayStaff && <Button variant="outlined" onClick={() => setEdit(true)}>Start investigation</Button>}
          </>
        )}
        {inv?.id && (
          <>
            <Typography variant="body2"><strong>Lead:</strong> {inv.leadName}</Typography>
            {inv.team.length > 0 && <Typography variant="body2"><strong>Team:</strong> {inv.team.map((m) => m.name + (m.role ? ` (${m.role})` : '')).join(', ')}</Typography>}
            <Typography variant="body2" color="text.secondary">
              Started {formatDate(inv.startedOn)}, due {formatDate(inv.dueOn)}{inv.completedAt && `, finished ${formatDateTime(inv.completedAt)} by ${inv.completedBy}`}
            </Typography>
            {Object.keys(inv.causes).length > 0 && <Box sx={{ my: 1.5 }}><FishboneDiagram causes={inv.causes} problem={problem} /></Box>}
            {inv.whys.map((w, i) => <Typography key={i} variant="body2" sx={{ pl: i * 2 }}>{i + 1}. Why? {w}</Typography>)}
            {inv.rootCause && <Typography variant="body2" sx={{ mt: 1.5, whiteSpace: 'pre-line' }}><strong>Root cause:</strong> {inv.rootCause}</Typography>}
            {inv.mayEdit && (
              <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                <Button variant="outlined" onClick={() => setEdit(true)}>Edit investigation</Button>
                <Button variant="contained" onClick={finish}>Finish investigation</Button>
              </Stack>
            )}
          </>
        )}
      </AccordionDetails>
      {edit && <InvestigationDialog inv={inv} slug={slug} recordId={recordId} problem={problem} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load(); }} />}
    </Accordion>
  );
};

export default InvestigationSection;
