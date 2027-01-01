import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Button, IconButton, Tooltip, Alert, Chip, Stack,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Divider, LinearProgress, MenuItem, Autocomplete, Link,
} from '@mui/material';
import {
  Edit as EditIcon, Refresh as RefreshIcon,
  CheckCircle as ApproveIcon, Cancel as RejectIcon,
} from '@mui/icons-material';
import {
  getCapaFollowUpApi, raiseCapaFollowUpApi, listCapaAssessmentsApi, submitCapaAssessmentApi, reviewCapaAssessmentApi,
  getEcQuestionsApi, getEcAnswersApi, upsertEcAnswerApi,
} from '../../api/qmsApi';
import { formatDate, formatDateTime, inWords } from '../../utils/helpers';
import { Link as RouterLink } from 'react-router-dom';

/**
 * QmsCapaAssessmentsSection — post-closure CAPA effectiveness lifecycle.
 *
 * One row per scheduled cycle. Two actor flows:
 *
 *   • Responsible-dept member: when a row is PENDING (or REJECTED for
 *     re-submission), they click the pencil and submit Action Observed +
 *     Evidence + isEffective. Row → SUBMITTED.
 *
 *   • QA Reviewer: when a row is SUBMITTED, they click Approve or Reject
 *     with a review comment. Row → ACCEPTED or REJECTED.
 *
 * Accept/reject auto-promotes the parent CAPA's status:
 *   any row PENDING/REJECTED  → CAPA at EFFECTIVENESS_PENDING
 *   any row SUBMITTED         → CAPA at EFFECTIVENESS_REVIEW
 *   every row ACCEPTED        → CAPA at EFFECTIVENESS_VERIFIED (terminal)
 *   accepted "not effective"  → stays at EFFECTIVENESS_REVIEW until QA raises a
 *                               follow-up CAPA, then EFFECTIVENESS_FAILED (terminal)
 */
/** Too early to fill in: the check is for a later day. */
const early = (r) => r.status === 'PENDING' && !!r.dueDate && r.dueDate > new Date().toLocaleDateString('en-CA');

/** QA says why the CAPA did not work and who fills in the next one. */
const FollowUpDialog = ({ capaId, people, onClose, onRaised }) => {
  const [reason, setReason] = useState('');
  const [who, setWho] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await raiseCapaFollowUpApi(capaId, { reason: reason.trim(), assignedToId: who.id });
      onRaised();
    } catch (err) {
      setError(err.response?.data?.message || 'The CAPA could not be raised.');
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth PaperProps={{ component: 'form', autoComplete: 'off', onSubmit: save }}>
      <DialogTitle>Raise follow-up CAPA</DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Why did the CAPA not work?" required multiline rows={4} fullWidth sx={{ mt: 1, mb: 2 }} value={reason} onChange={(e) => setReason(e.target.value)} />
        <Autocomplete options={people} getOptionLabel={(p) => p.name} isOptionEqualToValue={(a, b) => a.id === b.id} value={who} onChange={(_, p) => setWho(p)}
                      renderOption={(props, p) => <li {...props} key={p.id}>{p.name}</li>}
                      renderInput={(params) => <TextField {...params} required label="Who fills in the new CAPA" />} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !reason.trim() || !who}>{busy ? 'Saving…' : 'Raise CAPA'}</Button>
      </DialogActions>
    </Dialog>
  );
};

const QmsCapaAssessmentsSection = ({ capaId, onUpdated, rights }) => {
  // Until the rights have loaded, show the buttons and let the server refuse.
  const canReview = rights ? rights.can.includes('QA_EFFECTIVENESS_REVIEW') : true;
  const canSubmit = rights ? rights.can.includes('DEPT_EFFECTIVENESS_SUBMIT') : true;
  const [rows, setRows]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState(null);

  // After an accepted "not effective": the follow-up CAPA, or whether one is still needed
  const [followUp, setFollowUp] = useState(null);
  const [raising, setRaising]   = useState(false);

  // Submit dialog (responsible dept fills a cycle)
  const [submitRow, setSubmitRow]       = useState(null);
  const [actionText, setActionText]     = useState('');
  const [evidenceRef, setEvidenceRef]   = useState('');
  const [isEffective, setIsEffective]   = useState('');
  const [submitSaving, setSubmitSaving] = useState(false);
  const [submitError, setSubmitError]   = useState(null);

  // Review dialog (QA accepts / rejects)
  const [reviewRow, setReviewRow]       = useState(null);
  const [reviewDecision, setReviewDecision] = useState('ACCEPTED');
  const [reviewComment, setReviewComment]   = useState('');
  const [reviewSaving, setReviewSaving]     = useState(false);

  // Stage 15A (Batch-5) — 12-point EC questionnaire state. Loaded lazily
  // once the review dialog opens and keyed by assessment row id. The
  // "complete" flag drives the Accept button's disabled state so QA
  // can't accept a cycle without answering all 12 questions.
  const [ecQuestions, setEcQuestions] = useState([]);
  const [ecAnswers, setEcAnswers]     = useState({}); // code → {answer, remark}
  const [ecLoading, setEcLoading]     = useState(false);
  const [ecSavingCode, setEcSavingCode] = useState(null);
  const [reviewError, setReviewError]       = useState(null);

  const fetch = useCallback(async () => {
    if (!capaId) return;
    setLoading(true); setError(null);
    try {
      const { data } = await listCapaAssessmentsApi(capaId);
      const list = data?.data || [];
      setRows(list);
      const bad = list.some((r) => r.status === 'ACCEPTED' && r.isEffective === false);
      setFollowUp(bad ? (await getCapaFollowUpApi(capaId)).data?.data : null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assessments.');
    } finally {
      setLoading(false);
    }
  }, [capaId]);

  useEffect(() => { fetch(); }, [fetch]);

  const openSubmit = (row) => {
    setSubmitRow(row);
    setActionText(row.actionObserved || '');
    setEvidenceRef(row.evidenceRef || '');
    setIsEffective(row.isEffective == null ? '' : row.isEffective ? 'YES' : 'NO');
    setSubmitError(null);
  };

  const handleSubmit = async () => {
    if (!submitRow || !actionText.trim() || !isEffective) return;
    setSubmitSaving(true); setSubmitError(null);
    try {
      await submitCapaAssessmentApi(submitRow.id, {
        actionObserved: actionText.trim(),
        evidenceRef:    evidenceRef.trim() || null,
        isEffective:    isEffective === 'YES',
      });
      setSubmitRow(null);
      await fetch();
      onUpdated?.();
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to submit assessment.');
    } finally {
      setSubmitSaving(false);
    }
  };

  const openReview = (row, decision) => {
    setReviewRow(row);
    setReviewDecision(decision);
    setReviewComment('');
    setReviewError(null);
    // Stage 15A (Batch-5) — lazy-load questionnaire + any prior answers.
    setEcLoading(true);
    Promise.all([getEcQuestionsApi(), getEcAnswersApi(row.id)])
      .then(([qRes, aRes]) => {
        setEcQuestions(qRes.data?.data || []);
        const byCode = {};
        (aRes.data?.data || []).forEach((a) => {
          if (a.answer) byCode[a.questionCode] = { answer: a.answer, remark: a.remark || '' };
        });
        setEcAnswers(byCode);
      })
      .catch(() => {
        setEcQuestions([]);
        setEcAnswers({});
      })
      .finally(() => setEcLoading(false));
  };

  // Stage 15A (Batch-5) — persist one answer per question. Debounced at
  // the UI layer (user leaves the field or picks a new option) rather
  // than per-keystroke to keep the request volume sane.
  const saveEcAnswer = async (questionCode, next) => {
    if (!reviewRow) return;
    setEcSavingCode(questionCode);
    try {
      await upsertEcAnswerApi(reviewRow.id, {
        questionCode,
        answer: next.answer || null,
        remark: next.remark || null,
      });
    } catch (err) {
      // Non-fatal — the local state already updated. QA can retry.
    } finally {
      setEcSavingCode(null);
    }
  };

  // All 12 questions must carry a YES/NO/N_A before Accept is enabled.
  // Rejection does not need the questionnaire — it sends the cycle back.
  const ecComplete = ecQuestions.length > 0
    && ecQuestions.every((q) => ecAnswers[q.code]?.answer);

  const handleReview = async () => {
    if (!reviewRow || !reviewComment.trim()) return;
    setReviewSaving(true); setReviewError(null);
    try {
      await reviewCapaAssessmentApi(reviewRow.id, {
        decision: reviewDecision,
        comment:  reviewComment.trim(),
      });
      setReviewRow(null);
      await fetch();
      onUpdated?.();
    } catch (err) {
      setReviewError(err.response?.data?.message || 'Failed to record review.');
    } finally {
      setReviewSaving(false);
    }
  };

  const statusColor = (s) => {
    switch (s) {
      case 'ACCEPTED':  return 'success';
      case 'REJECTED':  return 'error';
      case 'SUBMITTED': return 'warning';
      default:          return 'default';
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
        <Typography variant="caption" fontWeight={700} textTransform="uppercase"
                    letterSpacing={0.5} color="text.secondary" sx={{ flex: 1 }}>
          Effectiveness Checks
        </Typography>
        <Tooltip title="Refresh">
          <IconButton size="small" onClick={fetch}>
            <RefreshIcon fontSize="inherit" />
          </IconButton>
        </Tooltip>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

      {followUp?.needed && (
        <Alert severity="error" sx={{ mb: 1 }}
               action={followUp.people?.length > 0 && <Button color="inherit" size="small" onClick={() => setRaising(true)}>Raise follow-up CAPA</Button>}>
          This CAPA was found not effective. {followUp.people?.length > 0
            ? 'It can finish when a follow-up CAPA is raised.' : 'QA has to raise a follow-up CAPA before it can finish.'}
        </Alert>
      )}
      {followUp?.capaId && (
        <Alert severity="info" sx={{ mb: 1 }}>
          This CAPA was not effective. Follow-up: <Link component={RouterLink} to={`/qms/capa?record=${followUp.capaId}`}>{followUp.number}</Link> ({inWords(followUp.status)})
        </Alert>
      )}
      {raising && (
        <FollowUpDialog capaId={capaId} people={followUp?.people || []} onClose={() => setRaising(false)}
                        onRaised={async () => { setRaising(false); await fetch(); onUpdated?.(); }} />
      )}

      {loading && rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Loading…</Typography>
      ) : rows.length === 0 ? (
        <Alert severity="info">
          No effectiveness checks are planned for this CAPA.
        </Alert>
      ) : (
        <Stack spacing={1}>
          {rows.map((r) => (
            <Box key={r.id} sx={{
                border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
                p: 1.2,
                bgcolor: r.status === 'ACCEPTED' ? 'success.50' :
                         r.status === 'REJECTED' ? 'error.50'   :
                         r.status === 'SUBMITTED'? 'warning.50' :
                                                    'background.paper',
              }}>
              <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                {/* P1 · Batch-2 — harmonised EC-###### number. */}
                {r.recordNumber && (
                  <Chip size="small" variant="outlined" label={r.recordNumber}
                        sx={{ fontFamily: 'monospace', fontSize: '0.7rem' }} />
                )}
                <Typography variant="body2" fontWeight={600}>
                  Check {r.sequenceNo}
                  {r.dueDate && <Typography component="span" variant="caption"
                                            color="text.secondary" sx={{ ml: 0.5 }}>
                    · due {formatDate(r.dueDate)}
                  </Typography>}
                </Typography>
                <Chip size="small" label={inWords(r.status)} color={statusColor(r.status)} />
                {r.isEffective != null && <Chip size="small" variant="outlined" color={r.isEffective ? 'success' : 'error'} label={r.isEffective ? 'Effective' : 'Not effective'} />}
                {early(r) && canSubmit && <Typography variant="caption" color="text.secondary">can be filled in from {formatDate(r.dueDate)}</Typography>}
                {r.completedByName && (
                  <Typography variant="caption" color="text.secondary">
                    by <strong>{r.completedByName}</strong>
                    {r.completedAt ? ` · ${formatDateTime(r.completedAt)}` : ''}
                  </Typography>
                )}
                <Box sx={{ flex: 1 }} />
                {/* Submit / re-submit (PENDING or REJECTED rows) */}
                {canSubmit && (r.status === 'PENDING' || r.status === 'REJECTED') && !early(r) && (
                  <Tooltip title={r.status === 'REJECTED'
                      ? 'Fill in again (QA sent it back)'
                      : 'Fill in this check'}>
                    <IconButton size="small" color="primary" onClick={() => openSubmit(r)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                {/* QA review buttons (SUBMITTED rows) */}
                {canReview && r.status === 'SUBMITTED' && (
                  <>
                    <Tooltip title="Accept this check">
                      <IconButton size="small" color="success"
                                  onClick={() => openReview(r, 'ACCEPTED')}>
                        <ApproveIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Send back to the department">
                      <IconButton size="small" color="error"
                                  onClick={() => openReview(r, 'REJECTED')}>
                        <RejectIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </>
                )}
              </Box>
              {r.actionObserved && (
                <Typography variant="body2" sx={{ mt: 0.6, whiteSpace: 'pre-wrap' }}>
                  <strong>Observed:</strong> {r.actionObserved}
                </Typography>
              )}
              {r.evidenceRef && (
                <Typography variant="caption" color="text.secondary">
                  Evidence: {r.evidenceRef}
                </Typography>
              )}
              {r.reviewComment && (
                <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>
                  <strong>QA Review ({inWords(r.reviewStatus)}):</strong> {r.reviewComment}
                  {r.reviewedByName && (
                    <Typography component="span" variant="caption"
                                color="text.secondary" sx={{ ml: 0.5 }}>
                      — {r.reviewedByName}
                      {r.reviewedAt ? ` · ${formatDateTime(r.reviewedAt)}` : ''}
                    </Typography>
                  )}
                </Typography>
              )}
            </Box>
          ))}
        </Stack>
      )}

      {/* Submit-cycle dialog */}
      <Dialog open={!!submitRow} onClose={() => setSubmitRow(null)} maxWidth="sm" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleSubmit(); } }}>
        <DialogTitle>Check {submitRow?.sequenceNo}: what did you find?</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {submitError && <Alert severity="error" sx={{ mb: 2 }}>{submitError}</Alert>}
          <TextField label="Action Observed" required multiline rows={4} fullWidth
                     value={actionText} onChange={(e) => setActionText(e.target.value)}
                     placeholder="What did you observe? Was the corrective action effective?"
                     sx={{ mb: 2 }} inputProps={{ autoComplete: 'off' }} />
          <TextField label="Evidence Reference" fullWidth
                     value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)}
                     placeholder="DMS document #, photo file, etc."
                     sx={{ mb: 1 }} inputProps={{ autoComplete: 'off' }} />
          <TextField select required fullWidth label="Is the CAPA effective?" value={isEffective} sx={{ mt: 1 }}
                     onChange={(e) => setIsEffective(e.target.value)}
                     helperText={isEffective === 'NO' ? 'If QA agrees, a follow-up CAPA has to be raised.' : undefined}>
            <MenuItem value="YES">Yes, it works</MenuItem>
            <MenuItem value="NO">No, it is not effective</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSubmitRow(null)} disabled={submitSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  disabled={submitSaving || !actionText.trim() || !isEffective}>
            {submitSaving ? 'Submitting…' : 'Submit'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Review-cycle dialog */}
      <Dialog open={!!reviewRow} onClose={() => setReviewRow(null)} maxWidth="md" fullWidth
              PaperProps={{ component: 'form', autoComplete: 'off',
                            onSubmit: (e) => { e.preventDefault(); handleReview(); } }}>
        <DialogTitle>
          Check {reviewRow?.sequenceNo}: {reviewDecision === 'ACCEPTED' ? 'accept' : 'send back'}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {reviewError && <Alert severity="error" sx={{ mb: 2 }}>{reviewError}</Alert>}
          <Alert severity={reviewDecision === 'ACCEPTED' && reviewRow?.isEffective !== false ? 'success' : 'warning'} sx={{ mb: 2 }}>
            {reviewDecision === 'ACCEPTED'
              ? (reviewRow?.isEffective === false
                ? 'The department says the CAPA is not effective. If you accept this, a follow-up CAPA has to be raised before this CAPA can finish.'
                : 'The answer of the department can then no longer be changed. The CAPA is verified when all checks are accepted.')
              : 'The department gets the check back and fills it in again.'}
          </Alert>

          {/* Stage 15A (Batch-5) — 12-point EC questionnaire. Accept is
              blocked until every row carries YES/NO/N_A per TRACKQS spec.
              Reject skips the questionnaire since the cycle isn't closing. */}
          {reviewDecision === 'ACCEPTED' && (
            <>
              <Divider sx={{ mb: 1.5 }} />
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                Effectiveness Check — 12-point questionnaire
              </Typography>
              {ecLoading ? (
                <LinearProgress sx={{ mb: 2 }} />
              ) : (
                <Stack spacing={1.25} sx={{ mb: 2 }}>
                  {ecQuestions.map((q) => {
                    const cur = ecAnswers[q.code] || { answer: '', remark: '' };
                    const setLocal = (next) => {
                      setEcAnswers((prev) => ({ ...prev, [q.code]: { ...cur, ...next } }));
                    };
                    return (
                      <Box key={q.code} sx={{ p: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                        <Stack direction="row" spacing={1} alignItems="flex-start">
                          <Chip size="small" label={q.code} variant="outlined" />
                          <Typography variant="body2" sx={{ flex: 1 }}>{q.question}</Typography>
                          <TextField
                            select size="small" sx={{ minWidth: 110 }}
                            value={cur.answer || ''}
                            disabled={ecSavingCode === q.code}
                            onChange={(e) => {
                              const next = { ...cur, answer: e.target.value };
                              setLocal({ answer: e.target.value });
                              saveEcAnswer(q.code, next);
                            }}
                          >
                            <MenuItem value=""><em>— Pick —</em></MenuItem>
                            <MenuItem value="YES">Yes</MenuItem>
                            <MenuItem value="NO">No</MenuItem>
                            <MenuItem value="N_A">N/A</MenuItem>
                          </TextField>
                        </Stack>
                        <TextField
                          size="small" fullWidth placeholder="Remark (optional)"
                          sx={{ mt: 0.75 }}
                          value={cur.remark || ''}
                          onChange={(e) => setLocal({ remark: e.target.value })}
                          onBlur={() => cur.answer && saveEcAnswer(q.code, cur)}
                        />
                      </Box>
                    );
                  })}
                  {!ecComplete && !ecLoading && (
                    <Alert severity="warning" sx={{ mt: 1 }}>
                      Answer every question (Yes / No / N/A) before you accept this check.
                    </Alert>
                  )}
                </Stack>
              )}
            </>
          )}

          <TextField label="Review Comment" required multiline rows={3} fullWidth
                     value={reviewComment} onChange={(e) => setReviewComment(e.target.value)}
                     inputProps={{ autoComplete: 'off' }} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReviewRow(null)} disabled={reviewSaving}>Cancel</Button>
          <Button type="submit" variant="contained"
                  color={reviewDecision === 'ACCEPTED' ? 'success' : 'error'}
                  disabled={reviewSaving || !reviewComment.trim()
                            || (reviewDecision === 'ACCEPTED' && !ecComplete)}>
            {reviewSaving ? 'Saving…' : (reviewDecision === 'ACCEPTED' ? 'Accept' : 'Send back')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default QmsCapaAssessmentsSection;
