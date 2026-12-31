import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Button, IconButton, Tooltip, Alert, Chip, Stack,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
  FormControlLabel, Switch, Checkbox,
} from '@mui/material';
import {
  Add as AddIcon, Edit as EditIcon, Refresh as RefreshIcon,
  Block as VoidIcon,
  Replay as ReopenIcon,   // P1 · Batch-5 — Return to Owner
} from '@mui/icons-material';
import {
  listDeptCommentsApi, requestDeptCommentApi, fillDeptCommentApi,
  voidDeptCommentApi,
  // Round-N (2026-07-04) tester CC-Point-2 · Issue 6.
  listDeptActionItemsApi, createDeptActionItemApi,
  updateDeptActionItemApi, voidDeptActionItemApi, recordActionItemExtensionApi,
} from '../../api/qmsCommonApi';
import { useVoidReason, VoidedChip, VoidedNote } from '../../components/VoidReason';
import { listDepartmentsApi } from '../../api/orgApi';
// Stage 15A (Batch-10) — CFT group master, shared by CC + Deviation.
import { getCftGroupsApi } from '../../api/qmsApi';
import { formatDateTime } from '../../utils/helpers';
import { inWords } from '../../utils/helpers';

/**
 * QmsDepartmentCommentsSection — fan-out comments per department.
 *
 *  - QA Reviewer / QA Head clicks "Request comment" → picks a department.
 *  - The HOD of that department later clicks "Fill comment" on the row.
 *
 * Backend rejects unauthorised actors; we just hide the buttons opportunistically.
 *
 * Props:
 *   commonSlug          : kebab-case backend recordType
 *   recordId            : numeric id of the QMS record
 *   currentUser         : optional — if provided we hide actions when clearly not
 *                          applicable (purely UX, server still enforces)
 *   recordTargetDate    : optional — parent record's target_completion_date.
 *                          When supplied, the Fill dialog's Target Date picker
 *                          uses this as the max= upper bound (item 23 of the
 *                          May 2026 tester feedback). The server is still
 *                          authoritative.
 */
// Round-N (2026-07-04) tester CC-Point-2 · Issue 6: per-row inline
// panel that lists / adds / edits / deletes the discrete action items
// attached to a dept-comment row. Only the dept's HOD sees the
// add / edit / delete controls; the backend authorizes.
const STATUS_COLOR = { PENDING: 'warning', IN_PROGRESS: 'info', COMPLETED: 'success' };

const daysUntil = (yyyyMmDd) => {
  if (!yyyyMmDd) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const dt = new Date(yyyyMmDd + 'T00:00:00');
  return Math.round((dt - today) / (24 * 3600 * 1000));
};

const EMPTY_ITEM = { description: '', targetDate: '', status: 'PENDING', mandatory: true, actionTaken: '' };
/** The date can be typed until it has passed or was extended; after that only an extension moves it. */
const canMoveDate = (item) => !item?.id || (!item.extensionDate && !(daysUntil(item.targetDate) < 0));

const ActionItemsList = ({ commonSlug, recordId, deptCommentId, canEdit, recordTargetDate }) => {
  const [items, setItems]   = useState([]);
  const [error, setError]   = useState(null);
  const [editing, setEditing] = useState(null); // null = closed; {} = new; row = edit
  const [form, setForm]     = useState(EMPTY_ITEM);
  const [extending, setExtending] = useState(null); // the action being extended
  const [ext, setExt] = useState({ date: '', reason: '' });
  const [saving, setSaving] = useState(false);
  const [askReason, reasonDialog] = useVoidReason();
  const liveItems = items.filter((it) => !it.voided);

  const fetch = useCallback(async () => {
    try {
      const { data } = await listDeptActionItemsApi(commonSlug, recordId, deptCommentId);
      setItems(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load action items.');
    }
  }, [commonSlug, recordId, deptCommentId]);

  useEffect(() => { fetch(); }, [fetch]);

  const openNew = () => {
    setEditing({});
    setForm(EMPTY_ITEM);
    setError(null);
  };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      description: row.description || '',
      targetDate:  row.targetDate  || '',
      status:      row.status      || 'PENDING',
      mandatory:   row.mandatory !== false,
      actionTaken: row.actionTaken || '',
    });
    setError(null);
  };

  const save = async () => {
    if (!form.description.trim()) { setError('Description is required.'); return; }
    setSaving(true); setError(null);
    try {
      const payload = {
        description: form.description.trim(),
        targetDate:  form.targetDate || null,
        status:      form.status,
        mandatory:   form.mandatory,
        actionTaken: form.actionTaken.trim(),
      };
      if (editing && editing.id) {
        await updateDeptActionItemApi(commonSlug, recordId, deptCommentId, editing.id, payload);
      } else {
        await createDeptActionItemApi(commonSlug, recordId, deptCommentId, payload);
      }
      setEditing(null);
      await fetch();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save action item.');
    } finally {
      setSaving(false);
    }
  };

  const saveExtension = async () => {
    setSaving(true); setError(null);
    try {
      await recordActionItemExtensionApi(commonSlug, recordId, extending.id, { extensionDate: ext.date, extensionReason: ext.reason.trim() });
      setExtending(null);
      await fetch();
    } catch (err) {
      setError(err.response?.data?.message || 'The extension was not saved.');
    } finally { setSaving(false); }
  };

  // Action items are never deleted: they are voided with a reason and stay listed.
  const voidItem = async (row) => {
    const reason = await askReason({ title: `Void action item "${row.description.slice(0, 40)}"` });
    if (!reason) return;
    try {
      await voidDeptActionItemApi(commonSlug, recordId, deptCommentId, row.id, reason);
      await fetch();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to void the action item.');
    }
  };

  return (
    <Box sx={{
        mt: 1, pt: 1, borderTop: '1px dashed', borderColor: 'divider',
      }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        <Typography variant="caption" sx={{
            fontWeight: 700, letterSpacing: 0.4, color: 'text.secondary', flex: 1,
          }}>
          ACTION ITEMS ({liveItems.length})
        </Typography>
        {canEdit && (
          <Button size="small" startIcon={<AddIcon />} onClick={openNew}>
            Add
          </Button>
        )}
      </Box>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {items.length === 0 ? (
        <Typography variant="caption" color="text.secondary">
          No action items yet. {canEdit && 'Use "Add" to capture the first one.'}
        </Typography>
      ) : (
        <Stack spacing={0.6}>
          {items.map((it) => {
            const daysLeft = it.voided ? null : daysUntil(it.extensionDate || it.targetDate);
            const overdue = daysLeft != null && daysLeft < 0 && it.status !== 'COMPLETED';
            const dueSoon = daysLeft != null && daysLeft >= 0 && daysLeft <= 7 && it.status !== 'COMPLETED';
            return (
              <Box key={it.id} sx={{
                  p: 0.8, border: '1px solid', borderColor: 'divider', borderRadius: 1,
                  bgcolor: overdue ? 'error.50' : dueSoon ? 'warning.50' : 'background.paper',
                  ...(it.voided && { opacity: 0.6 }),
                }}>
                <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.6 }}>
                  {/* P1 · Batch-2 — harmonised AI-###### number next to each action item. */}
                  {it.recordNumber && (
                    <Chip size="small" variant="outlined" label={it.recordNumber}
                          sx={{ fontFamily: 'monospace', fontSize: '0.7rem' }} />
                  )}
                  <Typography variant="body2" sx={{ flex: 1, whiteSpace: 'pre-wrap', ...(it.voided && { textDecoration: 'line-through' }) }}>
                    {it.description}
                  </Typography>
                  <VoidedChip row={it} />
                  {it.mandatory === false && <Chip size="small" variant="outlined" label="Not mandatory" />}
                  <Chip size="small" color={STATUS_COLOR[it.status] || 'default'}
                        label={inWords(it.status || 'PENDING')} />
                  {canEdit && !it.voided && (
                    <>
                      {/* P1 · Batch-5 — "Return to Owner" quick action.
                          Lets QA/HOD flip a prematurely-completed action
                          item back to PENDING without opening the full
                          edit dialog. Visible only for COMPLETED items. */}
                      {it.status === 'COMPLETED' && (
                        <Tooltip title="Return to owner — reopen as PENDING">
                          <IconButton size="small" color="warning" onClick={async () => {
                            try {
                              await updateDeptActionItemApi(commonSlug, recordId, deptCommentId, it.id, {
                                description: it.description,
                                targetDate:  it.targetDate,
                                status:      'PENDING',
                              });
                              await fetch();
                            } catch (err) {
                              setError(err.response?.data?.message || 'Failed to reopen.');
                            }
                          }}>
                            <ReopenIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                      )}
                      {it.status !== 'COMPLETED' && it.targetDate && (
                        <Button size="small" color={overdue ? 'error' : 'inherit'} onClick={() => { setExtending(it); setExt({ date: '', reason: '' }); setError(null); }}>Extend</Button>
                      )}
                      <Tooltip title="Edit"><IconButton size="small" aria-label="Edit action item" onClick={() => openEdit(it)}>
                        <EditIcon fontSize="inherit" />
                      </IconButton></Tooltip>
                      <Tooltip title="Void (reason required)"><IconButton size="small" color="error" onClick={() => voidItem(it)}
                                                              aria-label="Void action item">
                        <VoidIcon fontSize="inherit" />
                      </IconButton></Tooltip>
                    </>
                  )}
                </Box>
                {it.actionTaken && <Typography variant="body2" sx={{ mt: 0.4, whiteSpace: 'pre-wrap' }}><strong>Action taken:</strong> {it.actionTaken}</Typography>}
                {it.extensionReason && <Typography variant="caption" color="text.secondary" component="div">Reason for extension: {it.extensionReason}</Typography>}
                {(it.targetDate || it.completedByName) && (
                  <Stack direction="row" spacing={0.6} sx={{ mt: 0.4 }} flexWrap="wrap">
                    {it.targetDate && (
                      <Chip size="small" variant="outlined"
                            color={overdue ? 'error' : dueSoon ? 'warning' : 'default'}
                            label={`Target ${it.targetDate}${it.extensionDate ? `, extended to ${it.extensionDate}` : ''}${daysLeft != null
                              ? ` · ${daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue`
                                    : daysLeft === 0 ? 'due today'
                                    : `${daysLeft}d left`}` : ''}`} />
                    )}
                    {it.completedByName && (
                      <Chip size="small" variant="outlined" color="success"
                            label={`Done · ${it.completedByName}`} />
                    )}
                  </Stack>
                )}
              </Box>
            );
          })}
        </Stack>
      )}

      {/* Add / Edit dialog */}
      <Dialog open={!!editing} onClose={() => setEditing(null)} maxWidth="xs" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); save(); } }}>
        <DialogTitle>{editing?.id ? 'Edit action item' : 'Add action item'}</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField label="Description" required multiline rows={2} fullWidth
                     value={form.description}
                     onChange={(e) => setForm({ ...form, description: e.target.value })}
                     inputProps={{ autoComplete: 'off' }} sx={{ mb: 2 }} />
          <TextField label="Target Date" type="date" fullWidth
                     InputLabelProps={{ shrink: true }}
                     value={form.targetDate} disabled={!canMoveDate(editing)}
                     onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                     inputProps={{ autoComplete: 'off', min: editing?.id ? undefined : new Date().toISOString().slice(0, 10) }}
                     helperText={!canMoveDate(editing) ? 'Use Extend to move this date.'
                       : editing?.id ? '' : 'Leave empty for 30 working days from the day the record was raised.'}
                     sx={{ mb: 2 }} />
          {form.targetDate && recordTargetDate && form.targetDate > recordTargetDate && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              This is after the record's own target date ({recordTargetDate}). Ask for an extension of the record as well.
            </Alert>
          )}
          <FormControlLabel sx={{ mb: 1 }} label="Mandatory: the record can't go to closure before this is completed"
                            control={<Checkbox checked={form.mandatory} onChange={(e) => setForm({ ...form, mandatory: e.target.checked })} />} />
          {editing && editing.id && (
            <TextField label="Status" select fullWidth
                       value={form.status}
                       onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {['PENDING', 'IN_PROGRESS', 'COMPLETED'].map((s) =>
                <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
            </TextField>
          )}
          {editing?.id && (
            <TextField label="Action Taken" multiline minRows={2} fullWidth sx={{ mt: 2 }} required={form.status === 'COMPLETED'}
                       value={form.actionTaken} onChange={(e) => setForm({ ...form, actionTaken: e.target.value })} />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!extending} onClose={() => setExtending(null)} maxWidth="xs" fullWidth
              PaperProps={{ component: 'form', onSubmit: (e) => { e.preventDefault(); saveExtension(); } }}>
        <DialogTitle>Extend {extending?.recordNumber}</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography variant="body2" sx={{ mb: 2 }}>Target date now: {extending?.extensionDate || extending?.targetDate}</Typography>
          <TextField label="New target date" type="date" required fullWidth InputLabelProps={{ shrink: true }} sx={{ mb: 2 }}
                     value={ext.date} onChange={(e) => setExt({ ...ext, date: e.target.value })} />
          <TextField label="Reason for the extension" required fullWidth multiline minRows={2}
                     value={ext.reason} onChange={(e) => setExt({ ...ext, reason: e.target.value })} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setExtending(null)} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !ext.date || !ext.reason.trim()}>Save extension</Button>
        </DialogActions>
      </Dialog>
      {reasonDialog}
    </Box>
  );
};

// Round-N (2026-07-04) tester CC-Point-2 · Issue 5: `frozen` prop
// disables Request-comment and remove icons. Panels pass frozen=true
// once the record has advanced past the QA invite stage so QA can no
// longer add/remove departments after the record was routed for
// comment.
const QmsDepartmentCommentsSection = ({ commonSlug, recordId, currentUser, recordTargetDate, onChange, frozen = false, rights }) => {
  // Until the rights have loaded, show the buttons and let the server refuse.
  const canAsk = rights ? rights.can.includes('QA_INVITE_DEPARTMENTS') : true;
  const [rows, setRows]               = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState(null);

  // Request-comment dialog
  const [reqOpen, setReqOpen]   = useState(false);
  const [reqDept, setReqDept]   = useState('');
  const [reqSaving, setReqSaving] = useState(false);
  const [reqError, setReqError] = useState(null);
  // Stage 15A (Batch-10) — CFT group mode. When mode === 'GROUP' the QA
  // picks a roster and every member department is invited in one shot.
  const [reqMode, setReqMode]       = useState('INDIVIDUAL');
  const [reqGroup, setReqGroup]     = useState('');
  const [cftGroups, setCftGroups]   = useState([]);

  // Fill-comment dialog
  const [fillRow, setFillRow]           = useState(null);
  const [fillText, setFillText]         = useState('');
  const [fillActionReq, setFillActionReq] = useState(false);
  const [fillTargetDate, setFillTargetDate] = useState('');
  const [fillSaving, setFillSaving]     = useState(false);
  const [fillError, setFillError]       = useState(null);

  const [askDeptReason, deptReasonDialog] = useVoidReason();

  const fetch = useCallback(async () => {
    if (!commonSlug || !recordId) return;
    setLoading(true); setError(null);
    try {
      const { data } = await listDeptCommentsApi(commonSlug, recordId);
      setRows(data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load department comments.');
    } finally {
      setLoading(false);
    }
  }, [commonSlug, recordId]);

  useEffect(() => { fetch(); }, [fetch]);

  useEffect(() => {
    listDepartmentsApi()
      .then(({ data }) => setDepartments(data?.data || []))
      .catch(() => {});
    // Stage 15A (Batch-10) — preload CFT groups once per mount so the
    // GROUP tab in the request dialog opens instantly.
    getCftGroupsApi()
      .then(({ data }) => setCftGroups(data?.data || []))
      .catch(() => {});
  }, []);

  // Request comment. Stage 15A (Batch-10) — in GROUP mode we fan out one
  // request per member department. Each call is independent at the API
  // layer, so partial failure (one dept already pending) doesn't rollback
  // the earlier successes; we surface a summary afterwards.
  const handleRequest = async () => {
    setReqSaving(true); setReqError(null);
    try {
      if (reqMode === 'GROUP') {
        const grp = cftGroups.find((g) => g.code === reqGroup);
        if (!grp) throw new Error('Pick a CFT group first.');
        const ids = (grp.memberDepartmentIds || '')
          .split(',').map((s) => Number(s.trim())).filter(Boolean)
          // Skip departments already in the pending set so we don't double-invite.
          .filter((id) => !pendingDeptIds.has(id));
        if (ids.length === 0) {
          throw new Error('Every member of this CFT group is already invited.');
        }
        const results = await Promise.allSettled(
          ids.map((id) => requestDeptCommentApi(commonSlug, recordId, id)));
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0 && failed === ids.length) {
          throw new Error('Every invite was rejected by the server — ' +
            (results[0].reason?.response?.data?.message || 'see the audit log.'));
        }
        if (failed > 0) {
          setReqError(`${ids.length - failed} dept(s) invited; ${failed} rejected.`);
        }
      } else {
        if (!reqDept) throw new Error('Pick a department.');
        await requestDeptCommentApi(commonSlug, recordId, reqDept);
      }
      setReqOpen(false); setReqDept(''); setReqGroup(''); setReqMode('INDIVIDUAL');
      fetch();
      onChange?.();
    } catch (err) {
      setReqError(err.response?.data?.message || err.message || 'Failed to request comment.');
    } finally {
      setReqSaving(false);
    }
  };

  // Fill comment
  const openFill = (row) => {
    setFillRow(row);
    setFillText(row.comment || '');
    setFillActionReq(!!row.actionRequired);
    setFillTargetDate(row.targetDate || '');
    setFillError(null);
  };
  const handleFill = async () => {
    if (!fillRow || !fillText.trim()) return;
    // Client-side check: when action_required = YES, target_date is mandatory
    // AND it must be ≤ the parent record's target_completion_date when that's
    // supplied. The backend re-validates both.
    // Round-3 R23: Target date is OPTIONAL even when Action Required = YES.
    // We only validate it when the user actually supplied a value.
    if (fillActionReq && fillTargetDate) {
      const today = new Date(); today.setHours(0,0,0,0);
      const picked = new Date(fillTargetDate + 'T00:00:00');
      if (picked <= today) {
        setFillError('Target Date must be a future date (later than today).');
        return;
      }
      if (recordTargetDate && fillTargetDate > recordTargetDate) {
        setFillError(
          `Target Date ${fillTargetDate} must be on or before the parent record's target completion date ${recordTargetDate}.`);
        return;
      }
    }
    setFillSaving(true); setFillError(null);
    try {
      await fillDeptCommentApi(commonSlug, recordId, fillRow.id, {
        departmentId:   fillRow.departmentId,
        comment:        fillText.trim(),
        actionRequired: fillActionReq,
        targetDate:     fillActionReq ? fillTargetDate : null,
      });
      setFillRow(null);
      fetch();
      onChange?.();
    } catch (err) {
      setFillError(err.response?.data?.message || 'Failed to save comment.');
    } finally {
      setFillSaving(false);
    }
  };

  // Filter dropdown: don't show departments that already have a PENDING row.
  // Voided requests stay listed (struck through) but no longer count anywhere.
  const liveRows = rows.filter((r) => !r.voided);
  const pendingDeptIds = new Set(liveRows.filter(r => r.status === 'PENDING')
                                     .map(r => r.departmentId));

  // Round-2 G1 — progress indicator. Tester was confused why the parent
  // record status stayed at "Pending Department Comment" after they
  // submitted their own row. The status correctly stays until ALL depts
  // have responded AND the QA Reviewer forwards — surface the count here
  // so it's not a mystery.
  const completedCount = liveRows.filter(r => r.status === 'COMPLETED').length;
  const pendingCount   = liveRows.filter(r => r.status === 'PENDING').length;
  const allDone        = liveRows.length > 0 && pendingCount === 0;

  // Heuristic: this user can probably FILL a row when the row's department
  // matches their own. Backend still authorises.
  const canFill = (row) => (rights
    ? rights.can.includes('DEPT_COMMENT') && rights.departments.includes(row.departmentId)
    : !!currentUser?.departmentId && currentUser.departmentId === row.departmentId);

  // Round-L (2026-06-27): show the remove icon on every PENDING row.
  // The backend gates which actors may actually delete (QA Reviewer /
  // QA Head / SUPER_ADMIN) — mirroring how canFill is just a heuristic.
  // Round-N (2026-07-04): freeze after the record moves past the QA
  // invite stage so QA cannot swap the dept list mid-review.
  const canRemove = (row) => canAsk && !frozen && !row.voided && row.status === 'PENDING';

  // Comment requests are never deleted: they are voided with a reason and stay listed.
  const handleRemove = async (row) => {
    const reason = await askDeptReason({
      title: `Void the comment request to ${row.departmentName}`,
      text: `${row.departmentName} will no longer need to comment. The request stays on the record, struck through, with your name, the time and this reason.`,
    });
    if (!reason) return;
    try {
      await voidDeptCommentApi(commonSlug, recordId, row.id, reason);
      fetch();
      onChange?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to void the comment request.');
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
        <Typography variant="caption" fontWeight={700} textTransform="uppercase"
                    letterSpacing={0.5} color="text.secondary" sx={{ flex: 1 }}>
          Department-Wise Comments
        </Typography>
        <Tooltip title="Refresh"><IconButton size="small" onClick={fetch}>
          <RefreshIcon fontSize="inherit" />
        </IconButton></Tooltip>
        {/* Round-N (2026-07-04) tester CC-Point-2 · Issue 5: hide the
            Request-comment button once the dept list is frozen (record
            past the QA invite stage). */}
        {!frozen && canAsk && (
          <Button size="small" startIcon={<AddIcon />} onClick={() => setReqOpen(true)} sx={{ ml: 1 }}>
            Request comment
          </Button>
        )}
        {frozen && (
          <Chip size="small" label="Locked" variant="outlined" sx={{ ml: 1 }}
                title="Department list is locked — QA has already routed the record for comment." />
        )}
      </Box>

      {/* Plain-English explainer — testers were confusing this section's
          per-department feedback with the stage panel's audit-trail comment.
          Keep the language explicit so the two are unmistakable. */}
      <Alert severity="info" icon={false} sx={{ mb: 1, py: 0.5 }}>
        <Typography variant="caption" sx={{ display: 'block' }}>
          <strong>This section captures each department&apos;s feedback on this record.</strong>
          {' '}Use <em>Request comment</em> to add a department, then that department&apos;s
          HOD writes their response in the row below. The
          <em> &ldquo;Comment for audit trail&rdquo;</em> field on the stage panel above
          is separate — it&apos;s the audit reason for forwarding/rejecting the record itself.
        </Typography>
      </Alert>

      {/* Round-2 G1 — progress + ready-for-QA banner. */}
      {rows.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mb: 1 }} flexWrap="wrap">
          <Chip size="small" color="success" label={`${completedCount} responded`} />
          {pendingCount > 0 && (
            <Chip size="small" color="warning" label={`${pendingCount} pending`} />
          )}
        </Stack>
      )}
      {allDone && (
        <Alert severity="success" sx={{ mb: 1, py: 0.5 }}>
          <Typography variant="caption" sx={{ display: 'block' }}>
            <strong>All requested departments have responded.</strong>{' '}
            The record is now ready for the QA Reviewer to forward — the
            workflow remains at <em>Pending Department Comment</em> until QA
            clicks <em>Approve / Forward</em> on the stage panel above.
          </Typography>
        </Alert>
      )}

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

      {loading && rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Loading…</Typography>
      ) : rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No department comments requested yet.
        </Typography>
      ) : (
        <Stack spacing={1}>
          {rows.map((r) => (
            <Box key={r.id} sx={{
                border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
                p: 1.2, bgcolor: r.voided ? 'action.hover' : r.status === 'COMPLETED' ? 'success.50' : 'warning.50',
                ...(r.voided && { opacity: 0.7 }),
              }}>
              <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="body2" fontWeight={600} sx={r.voided ? { textDecoration: 'line-through' } : undefined}>
                  {r.departmentName}
                </Typography>
                {r.voided ? <VoidedChip row={r} /> : (
                  <Chip size="small" label={inWords(r.status)}
                        color={r.status === 'COMPLETED' ? 'success' : 'warning'} />
                )}
                {r.doneByName && (
                  <Typography variant="caption" color="text.secondary">
                    by <strong>{r.doneByName}</strong>
                    {r.doneAt ? ` · ${formatDateTime(r.doneAt)}` : ''}
                  </Typography>
                )}
                <Box sx={{ flex: 1 }} />
                {!r.voided && r.status === 'PENDING' && canFill(r) && (
                  <Tooltip title="Fill in comment">
                    <IconButton size="small" color="primary" onClick={() => openFill(r)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                {/* Round-L (2026-06-27): QA can drop a PENDING row in case
                    the wrong dept was invited. */}
                {canRemove(r) && (
                  <Tooltip title="Void this request (reason required)">
                    <IconButton size="small" color="error" onClick={() => handleRemove(r)}
                                aria-label={`Void comment request to ${r.departmentName}`}>
                      <VoidIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
              <VoidedNote row={r} />
              {r.comment && (
                <Typography variant="body2" sx={{ mt: 0.6, whiteSpace: 'pre-wrap' }}>
                  {r.comment}
                </Typography>
              )}
              {/* Action Required + Target Date — surfaced when set */}
              {r.actionRequired && (
                <Stack direction="row" spacing={1} sx={{ mt: 0.6 }} flexWrap="wrap">
                  <Chip size="small" color="warning" label="Action Required" />
                  {r.targetDate && (
                    <Chip size="small" variant="outlined" label={`Target ${r.targetDate}`} />
                  )}
                </Stack>
              )}

              {/* Round-N (2026-07-04) tester CC-Point-2 · Issue 6:
                  multi-action-item panel per dept row. Dept HOD adds
                  discrete items with independent target dates. */}
              {!r.voided && <ActionItemsList
                commonSlug={commonSlug}
                recordId={recordId}
                deptCommentId={r.id}
                canEdit={canFill(r)}
                recordTargetDate={recordTargetDate}
              />}
            </Box>
          ))}
        </Stack>
      )}

      {/* Request-comment dialog. Stage 15A (Batch-10) — toggle between a
          single-department pick and a CFT-group pick that fans out one
          invite per member in one click. */}
      <Dialog open={reqOpen} onClose={() => setReqOpen(false)} maxWidth="xs" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleRequest(); } }}>
        <DialogTitle>Request department comment</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {reqError && <Alert severity="error" sx={{ mb: 2 }}>{reqError}</Alert>}
          <TextField select fullWidth label="Mode" sx={{ mb: 1.5 }}
                     value={reqMode} onChange={(e) => setReqMode(e.target.value)}
                     helperText={reqMode === 'GROUP'
                       ? 'Invites every member of the CFT roster in one click.'
                       : 'Invite a single department.'}>
            <MenuItem value="INDIVIDUAL">Single department</MenuItem>
            <MenuItem value="GROUP" disabled={cftGroups.length === 0}>
              CFT group {cftGroups.length === 0 ? '(no rosters defined)' : ''}
            </MenuItem>
          </TextField>
          {reqMode === 'INDIVIDUAL' ? (
            <TextField label="Department" select required fullWidth value={reqDept}
                       onChange={(e) => setReqDept(e.target.value)}
                       helperText="The HOD of the chosen department will be asked to comment.">
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.id} disabled={pendingDeptIds.has(d.id)}>
                  {d.name} ({d.code}) {pendingDeptIds.has(d.id) ? '· already pending' : ''}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <TextField label="CFT Group" select required fullWidth value={reqGroup}
                       onChange={(e) => setReqGroup(e.target.value)}
                       helperText={(() => {
                         const g = cftGroups.find((x) => x.code === reqGroup);
                         if (!g) return 'Pick a roster to see its member departments.';
                         const ids = (g.memberDepartmentIds || '').split(',').map(Number);
                         const names = departments.filter((d) => ids.includes(d.id)).map((d) => d.code);
                         return names.length
                           ? `Members: ${names.join(', ')}`
                           : 'This group has no member departments configured.';
                       })()}>
              {cftGroups.map((g) => (
                <MenuItem key={g.code} value={g.code}>
                  {g.name} ({g.code})
                </MenuItem>
              ))}
            </TextField>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReqOpen(false)} disabled={reqSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  disabled={reqSaving || (reqMode === 'INDIVIDUAL' ? !reqDept : !reqGroup)}>
            {reqSaving ? 'Requesting…' : (reqMode === 'GROUP' ? 'Invite roster' : 'Request')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Fill-comment dialog — Remark + Action Required + (conditional) Target Date */}
      <Dialog open={!!fillRow} onClose={() => setFillRow(null)} maxWidth="sm" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleFill(); } }}>
        <DialogTitle>{fillRow?.departmentName} — department feedback</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {fillError && <Alert severity="error" sx={{ mb: 2 }}>{fillError}</Alert>}
          <Alert severity="info" sx={{ mb: 2 }}>
            Write your <strong>department&apos;s remark</strong> on this change
            below. If your department needs to perform a follow-up action, toggle
            <em> Action / Activity Required</em> and supply a Target Date — it
            must be on or before the parent record&apos;s target completion date.
          </Alert>
          {/* 1. Department remark — Round-2 G1: was simply "Remark" before,
              which testers missed. Made the label explicit so it can't be
              confused with the audit-trail remark on the parent stage panel. */}
          <TextField
            label="Department Remark / Feedback"
            required multiline rows={5} fullWidth
            value={fillText} onChange={(e) => setFillText(e.target.value)}
            placeholder={`E.g. "Concur with the proposed change. Recommend updating SOP-123 before go-live."`}
            helperText="This is your department&apos;s response to the change. It appears in the row below once submitted."
            sx={{ mb: 2 }}
            inputProps={{ autoComplete: 'off' }} />

          {/* 2. Action / Activity Required toggle */}
          <FormControlLabel
            control={
              <Switch checked={fillActionReq}
                      onChange={(e) => {
                        setFillActionReq(e.target.checked);
                        if (!e.target.checked) setFillTargetDate('');
                      }} />
            }
            label={
              <span>
                <strong>Action / Activity Required</strong>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Tick if your department must perform a follow-up action against this change.
                </Typography>
              </span>
            }
            sx={{ alignItems: 'flex-start', mb: 1 }}
          />

          {/* 3. Conditional Target Date — only when Action Required = YES.
              Round-3 R23: now OPTIONAL (was required in Round-2). The
              picker still enforces strict-future + ≤ parent when supplied. */}
          {fillActionReq && (
            <TextField
              label="Target Date (optional)" type="date" fullWidth
              value={fillTargetDate}
              onChange={(e) => setFillTargetDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              placeholder="DD/MM/YYYY"
              inputProps={{
                autoComplete: 'off',
                min: (() => {
                  const d = new Date(); d.setDate(d.getDate() + 1);
                  return d.toISOString().slice(0, 10);
                })(),
                ...(recordTargetDate ? { max: recordTargetDate } : {}),
              }}
              helperText={
                recordTargetDate
                  ? `DD/MM/YYYY · Optional. If set, must be future and on or before the parent record's target completion date (${recordTargetDate}).`
                  : 'DD/MM/YYYY · Optional. Set a future date if your department needs a deadline.'
              }
              sx={{ mt: 1 }}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setFillRow(null)} disabled={fillSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  disabled={fillSaving || !fillText.trim()}>
            {fillSaving ? 'Saving…' : 'Submit comment'}
          </Button>
        </DialogActions>
      </Dialog>
      {deptReasonDialog}
    </Box>
  );
};

export default QmsDepartmentCommentsSection;
