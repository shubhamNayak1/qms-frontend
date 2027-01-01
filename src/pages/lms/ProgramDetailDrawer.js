import React, { useState, useEffect, useCallback } from 'react';
import {
  Drawer, Box, Typography, IconButton, Tooltip, Chip, Divider,
  CircularProgress, Alert, Button, Stack, LinearProgress,
  List, ListItem, ListItemText, ListItemIcon,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, Switch, FormControlLabel,
} from '@mui/material';
import {
  Close as CloseIcon, Refresh as RefreshIcon,
  Add as AddIcon, CheckCircle as CheckIcon, Cancel as CancelIcon,
  Article as DocIcon, VideoLibrary as VideoIcon, Link as LinkIcon,
  CalendarMonth as CalIcon, Badge as MandatoryIcon,
  WarningAmber as RejectIcon, Edit as EditIcon, HowToReg as AttendanceIcon,
} from '@mui/icons-material';
import { DocumentPicker } from '../dms/ChangeViews';
import { addDocumentLinkApi, retrainOnNewVersionApi, getProgramByIdApi, getProgramSessionsApi, raiseReviewApi, approveProgramApi,
  rejectProgramApi, planProgramApi, activateProgramApi,
  completeProgramApi, archiveProgramApi, reviseProgramApi, cancelSessionApi, completeSessionApi } from '../../api/lmsApi';
import { formatDate } from '../../utils/helpers';
import {
  PROGRAM_STATUS_COLORS, PROGRAM_STATUS_LABELS,
  TRAINING_TYPE_COLORS, TRAINING_TYPE_LABELS,
  TRAINING_SUBTYPE_LABELS, PROGRAM_TRANSITIONS, isEditable,
} from './lmsConstants';
import SessionDialog from './SessionDialog';
import AttendanceDialog from './AttendanceDialog';
import CreateProgramDialog from './CreateProgramDialog';
import AddMaterial from './AddMaterial';
import AssessmentSetupPanel from './AssessmentSetupPanel';
import { useAuth } from '../../store/AuthContext';

const CONTENT_ICONS = { DOCUMENT: <DocIcon fontSize="small" />, VIDEO: <VideoIcon fontSize="small" />, default: <LinkIcon fontSize="small" /> };

const SESSION_LABELS = { SCHEDULED: 'Scheduled', IN_PROGRESS: 'Held', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

const InfoRow = ({ label, value }) => value ? (
  <Box sx={{ display: 'flex', gap: 1, mb: 0.5 }}>
    <Typography variant="caption" color="text.secondary" sx={{ minWidth: 130 }}>{label}</Typography>
    <Typography variant="caption" fontWeight={600}>{value}</Typography>
  </Box>
) : null;

// ── Reason dialog (reject, revise, cancel a session) ──────────────────────────
const ReasonDialog = ({ ask, onClose }) => {
  const [reason, setReason] = useState('');
  const [busy,   setBusy]   = useState(false);
  const [err,    setErr]    = useState(null);
  useEffect(() => { setReason(''); setErr(null); }, [ask]);

  const handleConfirm = async () => {
    if (!reason.trim()) { setErr('A reason is required.'); return; }
    setBusy(true); setErr(null);
    try { await ask.run(reason.trim()); onClose(); }
    catch (e) { setErr(e.response?.data?.message || 'This was not saved.'); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={!!ask} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{ask?.title}</DialogTitle>
      <DialogContent>
        {ask?.text && <Typography variant="body2" color="text.secondary">{ask.text}</Typography>}
        {err && <Alert severity="error" sx={{ my: 1 }}>{err}</Alert>}
        <TextField label="Reason *" multiline rows={3} fullWidth size="small" value={reason}
          onChange={(e) => setReason(e.target.value)} sx={{ mt: 1.5 }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Back</Button>
        <Button variant="contained" color={ask?.color || 'primary'} onClick={handleConfirm} disabled={busy}>
          {busy ? <CircularProgress size={16} /> : ask?.button}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Main Drawer ───────────────────────────────────────────────────────────────
const ProgramDetailDrawer = ({ open, onClose, programId, onUpdated, canManage }) => {
  const { hasProduct, hasRole, user } = useAuth();
  const [program,  setProgram]  = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [actBusy,  setActBusy]  = useState(null); // action key being processed
  const [ask, setAsk] = useState(null);           // what needs a reason
  const [editing, setEditing] = useState(false);
  const [attendance, setAttendance] = useState(null);   // the session
  const [sessionDialogOpen, setSessionDialogOpen] = useState(false);
  const [editSession, setEditSession] = useState(null);

  const load = useCallback(async () => {
    if (!programId) return;
    setLoading(true); setError(null);
    try {
      const [pRes, sRes] = await Promise.all([
        getProgramByIdApi(programId),
        getProgramSessionsApi(programId).catch(() => ({ data: { data: [] } })),
      ]);
      setProgram(pRes.data?.data || pRes.data);
      const sd = sRes.data?.data;
      setSessions(Array.isArray(sd) ? sd : []);
    } catch {
      setError('Failed to load program details.');
    } finally {
      setLoading(false);
    }
  }, [programId]);

  useEffect(() => { if (open) load(); }, [open, load]);

  const [linking, setLinking] = useState(false);
  const [chosen, setChosen] = useState(null);
  const saveLink = async (call) => {
    setError(null);
    try { await call(); setLinking(false); setChosen(null); load(); return true; }
    catch (err) { setError(err.response?.data?.message || 'This was not saved.'); return false; }
  };

  const handleAction = async (action) => {
    setActBusy(action); setError(null);
    try {
      const apiMap = {
        'raise-review': () => raiseReviewApi(programId),
        'approve':       () => approveProgramApi(programId),
        'plan':          () => planProgramApi(programId),
        'activate':      () => activateProgramApi(programId),
        'complete':      () => completeProgramApi(programId),
        'archive':       () => archiveProgramApi(programId),
      };
      await apiMap[action]();
      await load();
      onUpdated?.();
    } catch (e) {
      setError(e.response?.data?.message || `Action '${action}' failed.`);
    } finally {
      setActBusy(null);
    }
  };

  const handleSessionAction = async (sessionId, actionFn) => {
    setError(null);
    try { await actionFn(sessionId); await load(); }
    catch (e) { setError(e.response?.data?.message || 'The session was not changed.'); }
  };

  const withReason = (call) => async (reason) => { await call(reason); await load(); onUpdated?.(); };
  const askFor = (action) => setAsk(action === 'revise' ? {
    title: 'Revise this program', button: 'Revise',
    text: 'It becomes a draft again. Nobody can start it or take its exam until it is reviewed and approved again.',
    run: withReason((r) => reviseProgramApi(programId, r)),
  } : {
    title: 'Reject this program', button: 'Reject', color: 'error', run: withReason((r) => rejectProgramApi(programId, r)),
  });

  // Content, exam and settings change only in a draft.
  const canEdit = canManage && isEditable(program?.status);
  const canSchedule = canManage && ['APPROVED', 'PLANNED', 'ACTIVE'].includes(program?.status);
  // A second person approves: Head QA or the site head, but never who wrote it or handed it in.
  const approver = !!user?.qaHead || ['QA_HEAD', 'QA_MANAGER', 'SITE_HEAD'].some(hasRole);
  const transitions = (PROGRAM_TRANSITIONS[program?.status] || [])
    .filter((t) => (['approve', 'reject'].includes(t.action) ? approver && (t.action === 'reject' || !program.ownWork) : canManage));
  const compRate = program?.complianceRate != null ? `${program.complianceRate.toFixed(1)}%` : '—';

  return (
    <>
      <Drawer anchor="right" open={open} onClose={onClose}
        PaperProps={{ sx: { width: { xs: '100%', sm: 580 }, display: 'flex', flexDirection: 'column' } }}>

        {/* Header */}
        <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <Box sx={{ flex: 1, mr: 1 }}>
              {program && (
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                  {program.code}
                </Typography>
              )}
              <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                {program?.title || 'Loading…'}
              </Typography>
              {program && (
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  <Chip label={PROGRAM_STATUS_LABELS[program.status] || program.status}
                    size="small" color={PROGRAM_STATUS_COLORS[program.status] || 'default'} />
                  <Chip label={TRAINING_TYPE_LABELS[program.trainingType] || program.trainingType}
                    size="small" color={TRAINING_TYPE_COLORS[program.trainingType] || 'default'} variant="outlined" />
                  {program.trainingSubType && (
                    <Chip label={TRAINING_SUBTYPE_LABELS[program.trainingSubType] || program.trainingSubType}
                      size="small" variant="outlined" />
                  )}
                  {program.isMandatory && (
                    <Chip icon={<MandatoryIcon sx={{ fontSize: 12 }} />} label="Mandatory" size="small" color="warning" />
                  )}
                </Stack>
              )}
            </Box>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {canEdit && <Button size="small" startIcon={<EditIcon />} onClick={() => setEditing(true)}>Edit</Button>}
              <Tooltip title="Refresh"><IconButton size="small" onClick={load} disabled={loading}><RefreshIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Close"><IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton></Tooltip>
            </Box>
          </Box>
        </Box>

        {/* Body */}
        <Box sx={{ flex: 1, overflow: 'auto', px: 2.5, py: 2 }}>
          {loading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={28} /></Box>}
          {error   && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {program && !loading && (
            <>
              {/* Rejection banner */}
              {program.status === 'REJECTED' && program.rejectionReason && (
                <Alert severity="error" icon={<RejectIcon />} sx={{ mb: 2 }}>
                  <Typography variant="caption" fontWeight={700} display="block">Rejection Reason</Typography>
                  {program.rejectionReason}
                </Alert>
              )}

              {/* ── Stats ── */}
              <Box sx={{ display: 'flex', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
                {[
                  { label: 'Enrolled',    value: program.totalEnrollments ?? 0,    color: 'info.main' },
                  { label: 'Completed',   value: program.completedEnrollments ?? 0, color: 'success.main' },
                  { label: 'Compliance',  value: compRate,                           color: 'primary.main' },
                ].map(({ label, value, color }) => (
                  <Box key={label} sx={{ textAlign: 'center', p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2, minWidth: 90 }}>
                    <Typography variant="h5" fontWeight={800} color={color}>{value}</Typography>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                  </Box>
                ))}
                {program.examEnabled && (
                  <Box sx={{ textAlign: 'center', p: 1.5, border: '1px solid', borderColor: 'primary.light', borderRadius: 2, minWidth: 90 }}>
                    <Typography variant="h5" fontWeight={800} color="primary.main">{program.passScore}%</Typography>
                    <Typography variant="caption" color="text.secondary">Pass Score</Typography>
                  </Box>
                )}
              </Box>

              {/* ── Program Details ── */}
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Program Details</Typography>
              <InfoRow label="Category"    value={program.category} />
              <InfoRow label="Department"  value={program.departments || program.department} />
              <InfoRow label="Trainer"     value={program.trainerName || program.vendorName} />
              <InfoRow label="Coordinator" value={program.coordinatorName} />
              <InfoRow label="Location"    value={program.location} />
              <InfoRow label="Meeting Link" value={program.conferenceLink} />
              <InfoRow label="Duration"    value={program.estimatedDurationMinutes ? `${program.estimatedDurationMinutes} min` : null} />
              <InfoRow label="Cert Validity" value={program.certificateValidityYears ? `${program.certificateValidityYears} yr(s)` : null} />
              <InfoRow label="Deadline"    value={program.completionDeadlineDays ? `${program.completionDeadlineDays} days` : null} />
              <InfoRow label="Repeated"    value={program.refresherIntervalMonths ? `Every ${program.refresherIntervalMonths} months` : null} />
              <InfoRow label="Exam"        value={program.examEnabled ? `Enabled · Pass ${program.passScore}% · Max ${program.maxAttempts} attempts` : 'No Exam'} />
              <InfoRow label="Tags"        value={program.tags} />
              {program.practicalTasks && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="caption" color="text.secondary">Tasks of the practical check</Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{program.practicalTasks}</Typography>
                </Box>
              )}
              {program.description && (
                <Box sx={{ mt: 1, mb: 1.5 }}>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.25 }}>Description</Typography>
                  <Typography variant="body2">{program.description}</Typography>
                </Box>
              )}
              <InfoRow label="Created By"  value={program.createdBy} />
              <InfoRow label="Created At"  value={formatDate(program.createdAt)} />

              <Divider sx={{ my: 2 }} />

              {/* ── Sessions ── */}
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  Sessions <Chip label={sessions.length} size="small" sx={{ ml: 0.5 }} />
                </Typography>
                {canSchedule && (
                  <Button size="small" startIcon={<AddIcon />} onClick={() => { setEditSession(null); setSessionDialogOpen(true); }}>
                    Add Session
                  </Button>
                )}
              </Box>
              {sessions.length === 0 ? (
                <Typography variant="caption" color="text.disabled">{canManage && !canSchedule && isEditable(program.status) ? 'Sessions are added after the program is approved.' : 'No sessions yet.'}</Typography>
              ) : (
                <List dense disablePadding>
                  {sessions.map((s) => (
                    <ListItem key={s.id} disableGutters
                      sx={{ borderLeft: '3px solid', borderColor: s.status === 'COMPLETED' ? 'success.main' : s.status === 'CANCELLED' ? 'error.main' : 'primary.main',
                            pl: 1.5, mb: 0.5, borderRadius: '0 4px 4px 0', bgcolor: 'action.hover' }}>
                      <ListItemIcon sx={{ minWidth: 28 }}><CalIcon fontSize="small" color="action" /></ListItemIcon>
                      <ListItemText
                        primary={<Typography variant="body2" fontWeight={600}>{formatDate(s.sessionDate)}{s.sessionEndDate && s.sessionEndDate !== s.sessionDate ? ` – ${formatDate(s.sessionEndDate)}` : ''}</Typography>}
                        secondary={
                          <Typography variant="caption" color="text.secondary">
                            {[s.startTime, s.endTime].filter(Boolean).join(' – ')}
                            {[s.classroomName, s.venue].filter(Boolean).map((x) => ` · ${x}`).join('')}
                            {s.trainerName ? ` · ${s.trainerName}` : ''}
                            {s.presentCount ? ` · ${s.presentCount} present` : ''}
                          </Typography>
                        }
                      />
                      <Chip label={SESSION_LABELS[s.status] || s.status} size="small"
                        color={s.status === 'COMPLETED' ? 'success' : s.status === 'CANCELLED' ? 'error' : 'default'}
                        sx={{ fontSize: 10, mr: 0.5 }} />
                      {canManage && s.status !== 'CANCELLED' && (
                        <Tooltip title="Attendance">
                          <IconButton size="small" color="primary" aria-label="Attendance" onClick={() => setAttendance(s)}><AttendanceIcon fontSize="small" /></IconButton>
                        </Tooltip>
                      )}
                      {canManage && ['SCHEDULED', 'IN_PROGRESS'].includes(s.status) && (
                        <>
                          <Tooltip title="Edit session">
                            <IconButton size="small" aria-label="Edit session" onClick={() => { setEditSession(s); setSessionDialogOpen(true); }}><EditIcon fontSize="small" /></IconButton>
                          </Tooltip>
                          <Tooltip title="Mark Complete">
                            <IconButton size="small" color="success" onClick={() => handleSessionAction(s.id, completeSessionApi)}>
                              <CheckIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Cancel">
                            <IconButton size="small" color="error" onClick={() => setAsk({ title: 'Cancel this session', button: 'Cancel session', color: 'error', run: withReason((r) => cancelSessionApi(s.id, r)) })}>
                              <CancelIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </ListItem>
                  ))}
                </List>
              )}

              {/* ── Contents ── */}
              {(program.contents?.length > 0 || canManage) && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                    Materials <Chip label={program.contents?.length || 0} size="small" sx={{ ml: 0.5 }} />
                  </Typography>
                  {canEdit && <AddMaterial key={program.id} programId={program.id} save={saveLink} />}
                  <List dense disablePadding>
                    {(program.contents || []).map((c) => (
                      <ListItem key={c.id} disableGutters sx={{ mb: 0.25 }}>
                        <ListItemIcon sx={{ minWidth: 28 }}>
                          {CONTENT_ICONS[c.contentType] || CONTENT_ICONS.default}
                        </ListItemIcon>
                        <ListItemText
                          primary={<Typography variant="body2">{c.title}</Typography>}
                          secondary={<Typography variant="caption" color="text.secondary">{c.contentType?.replace('_', ' ')}{c.isRequired ? ' · Must be read' : ' · Optional'}{c.durationMinutes ? ` · ${c.durationMinutes} min` : ''}</Typography>}
                        />
                      </ListItem>
                    ))}
                  </List>
                </>
              )}

              {/* ── Document Links ── */}
              {program && hasProduct('DMS') && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Linked Documents <Chip label={program.documentLinks?.length || 0} size="small" sx={{ ml: 0.5 }} />
                    </Typography>
                    {canEdit && !linking && <Button size="small" startIcon={<AddIcon />} onClick={() => setLinking(true)}>Link Document</Button>}
                  </Box>
                  {linking && (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1 }}>
                      <DocumentPicker label="Document" value={chosen} onChange={setChosen} />
                      <Button size="small" onClick={() => setLinking(false)}>Cancel</Button>
                      <Button size="small" variant="contained" disabled={!chosen} onClick={() => saveLink(() => addDocumentLinkApi(program.id, { dmsDocumentId: chosen.id }))}>Link</Button>
                    </Box>
                  )}
                  {program.documentLinks?.length > 0 && (
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>With the switch on, a new version starts the training again for everyone who finished it.</Typography>
                  )}
                  <Stack spacing={0.5}>
                    {(program.documentLinks || []).map((d) => (
                      <Box key={d.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <DocIcon fontSize="small" color="action" />
                        <Typography variant="caption">{d.dmsDocNumber} v{d.dmsDocVersion}</Typography>
                        {d.dmsDocTitle && <Typography variant="caption" color="text.secondary">· {d.dmsDocTitle}</Typography>}
                        <Box sx={{ flex: 1 }} />
                        <FormControlLabel sx={{ mr: 0 }} label={<Typography variant="caption">Train again</Typography>}
                                          control={<Switch size="small" disabled={!canEdit} checked={!!d.triggerReviewOnUpdate} onChange={(e) => { const on = e.target.checked; saveLink(() => retrainOnNewVersionApi(program.id, d.id, on)); }} />} />
                      </Box>
                    ))}
                  </Stack>
                </>
              )}

              {/* ── Assessment / Online Exam Setup ── */}
              {program.examEnabled && canManage && (
                <AssessmentSetupPanel
                  programId={program.id}
                  programExamEnabled={program.examEnabled}
                  readOnly={!canEdit}
                />
              )}

              {/* ── Enrollment Compliance bar ── */}
              {program.totalEnrollments > 0 && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Enrollment Progress</Typography>
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.4 }}>
                      <Typography variant="caption" color="text.secondary">Completed / Total Enrolled</Typography>
                      <Typography variant="caption" fontWeight={700}>{program.completedEnrollments} / {program.totalEnrollments}</Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={Math.round((program.completedEnrollments / program.totalEnrollments) * 100)}
                      sx={{ height: 8, borderRadius: 4 }}
                      color={program.complianceRate >= 80 ? 'success' : program.complianceRate >= 50 ? 'warning' : 'error'}
                    />
                  </Box>
                </>
              )}
            </>
          )}
        </Box>

        {/* ── Workflow Actions Footer ── */}
        {approver && program?.status === 'UNDER_REVIEW' && program.ownWork && (
          <Alert severity="info" sx={{ mx: 2.5, mb: 1 }}>You wrote or handed in this program, so somebody else must approve it.</Alert>
        )}
        {transitions.length > 0 && (
          <Box sx={{ px: 2.5, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>Actions</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {transitions.map((t) => (
                <Button
                  key={t.action}
                  size="small"
                  variant={t.color === 'error' ? 'outlined' : 'contained'}
                  color={t.color === 'default' ? 'inherit' : t.color}
                  disabled={!!actBusy}
                  onClick={() => t.requireReason ? askFor(t.action) : handleAction(t.action)}
                  startIcon={actBusy === t.action ? <CircularProgress size={14} /> : null}
                >
                  {t.label}
                </Button>
              ))}
            </Stack>
            {transitions.find((t) => t.note) && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block', fontStyle: 'italic' }}>
                {transitions.find((t) => t.note).note}
              </Typography>
            )}
          </Box>
        )}
      </Drawer>

      <ReasonDialog ask={ask} onClose={() => setAsk(null)} />
      <CreateProgramDialog open={editing} program={program} onClose={() => setEditing(false)}
                           onCreated={() => { setEditing(false); load(); onUpdated?.(); }} />
      <AttendanceDialog session={attendance} programId={programId} onClose={() => setAttendance(null)}
                        onSaved={() => { load(); onUpdated?.(); }} />

      {/* Session dialog */}
      <SessionDialog
        open={sessionDialogOpen}
        onClose={() => setSessionDialogOpen(false)}
        onSaved={load}
        programId={programId}
        session={editSession}
      />
    </>
  );
};

export default ProgramDetailDrawer;
