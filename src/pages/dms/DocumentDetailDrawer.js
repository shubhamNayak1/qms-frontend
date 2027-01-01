import React, { useState, useEffect, useCallback } from 'react';
import {
  Drawer, Box, Typography, Chip,  IconButton,
  Tooltip, Button, CircularProgress, Alert, Tabs, Tab,
  Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, Paper, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, MenuItem,
} from '@mui/material';
import {
  Close        as CloseIcon,
  UploadFile   as UploadIcon,
  Download     as DownloadIcon,
  Send         as SubmitIcon,
  CheckCircle  as ApproveIcon,
  Cancel       as RejectIcon,
  Public       as PublishIcon,
  Archive      as ObsoleteIcon,
  Undo         as WithdrawIcon,
  AddCircle    as NewVersionIcon,
  Edit         as EditIcon,
  EventRepeat  as ReviewIcon,
  Person       as OwnerIcon,
  Groups       as ApproversIcon,
  FileCopy     as CopyIcon,
  Visibility   as ViewIcon,
  Bolt         as EmergencyIcon,
  Star         as StarIcon,
  StarBorder   as StarOffIcon,
  Gavel        as HoldIcon,
  Inventory2   as StoreIcon,
  ChangeCircle as ChangeIcon,
} from '@mui/icons-material';
import { formatDate, blobErrorMessage } from '../../utils/helpers';
import {
  getDocumentByIdApi,
  getDocumentVersionsApi,
  getDocumentApprovalsApi,
  downloadDocumentApi,
  saveDocumentDownload,
  getDocumentReadersApi,
  submitDocumentApi,
  approveDocumentApi,
  rejectDocumentApi,
  publishDocumentApi,
  obsoleteDocumentApi,
  withdrawDocumentApi,
  changeApproversApi, changeOwnerApi, getDmsPeopleApi, getApproverCandidatesApi,
  reviewDocumentApi, getDocumentReviewsApi,
  getDocumentCopiesApi, downloadArchivedApi, releaseInEmergencyApi, checkEmergencyApi, keepDocumentApi, markFavouriteApi,
} from '../../api/dmsApi';
import UploadDocumentDialog, { ACCESS_LEVELS } from './UploadDocumentDialog';
import PeoplePicker from './PeoplePicker';
import CompareDialog from './CompareDialog';
import WriteDialog from './WriteDialog';
import PdfDialog from './PdfDialog';
import RelatedTab from './RelatedTab';
import ReadingTab from './ReadingTab';
import NotReady from './NotReady';
import { AskChangeDialog } from './ChangeViews';
import ReadConfirmDialog from './ReadConfirmDialog';
import DocumentViewer from './DocumentViewer';
import { AskCopyDialog, CopyDialog, CopyTable, IssueCopyDialog } from './CopyViews';
import { StatusChip, ReviewCell, fmtDocDate } from './DmsViews';
import { categoryLabel, riskLabel, useDocTypes } from './docTypes';

// ── Workflow action definitions ────────────────────────────────────────────
const ACTIONS = {
  submit: {
    label: 'Submit for review', Icon: SubmitIcon, color: 'primary',
    commentLabel: 'Comments (optional)', required: false,
    people: 'approvers', peopleLabel: 'Approvers (optional)', reviewers: true,
    peopleHelp: 'Everyone you choose must approve. Empty: anyone who may approve documents can do it.',
  },
  approve: {
    label: 'Approve', Icon: ApproveIcon, color: 'success',
    commentLabel: 'Approval comments (optional)', required: false,
  },
  reject: {
    label: 'Return for changes', Icon: RejectIcon, color: 'error',
    commentLabel: 'What needs to change', required: true,
  },
  publish: {
    label: 'Make effective', Icon: PublishIcon, color: 'success',
    needsDate: true, dateLabel: 'Effective date (blank = today)',
  },
  obsolete: {
    label: 'Ask to retire', Icon: ObsoleteIcon, color: 'warning',
    commentLabel: 'Why is it no longer needed?', required: true,
    help: 'Someone else decides. Once accepted, the document is obsolete and its copies are recalled.',
  },
  emergency: {
    label: 'Emergency release', Icon: EmergencyIcon, color: 'error',
    needsDate: true, dateLabel: 'Approval to follow by (blank = 5 days)',
    commentLabel: "Why can't it wait for the approval?", required: true,
    help: 'The document is effective at once, without approval. Someone else must approve it afterwards.',
  },
  emergencyCheck: {
    label: 'Decide after emergency release', Icon: ApproveIcon, color: 'success',
    choices: [['yes', 'Approve'], ['no', 'Refuse: take it out of use']],
    commentLabel: 'Comments',
  },
  askChange: {
    label: 'Ask for a change', Icon: ChangeIcon, color: 'primary', dialog: true,
  },
  withdraw: {
    label: 'Withdraw', Icon: WithdrawIcon, color: 'warning',
    commentLabel: 'Reason', required: true,
  },
  approvers: {
    label: 'Change approvers', Icon: ApproversIcon, color: 'primary',
    people: 'approvers', peopleLabel: 'Approvers', peopleRequired: true,
    peopleHelp: 'Everyone here must approve. Approvals already given stay.',
  },
  owner: {
    label: 'Change owner', Icon: OwnerIcon, color: 'primary',
    commentLabel: 'Reason', required: true,
    people: 'owner', peopleLabel: 'New owner', peopleRequired: true,
    peopleHelp: 'Looks after the document and its periodic review.',
  },
  review: {
    label: 'Record review', Icon: ReviewIcon, color: 'success',
    choices: [['NO_CHANGE', 'No change needed'], ['CHANGE', 'Change needed'], ['RETIRE', 'No longer needed']],
    needsDate: true, dateRequired: true, dateLabel: 'Next review date',
    commentLabel: 'What was reviewed', required: true,
  },
  copy: {
    label: 'Issue copy', Icon: CopyIcon, color: 'primary', dialog: true,
  },
  askCopy: {
    label: 'Ask for a copy', Icon: CopyIcon, color: 'primary', dialog: true,
  },
  archive: {
    label: 'Download old version', Icon: DownloadIcon, color: 'warning',
    commentLabel: 'Why is this old version needed?', required: true,
    help: 'A PDF says on every page that this version must not be used.',
  },
  hold: {
    label: 'Legal hold', Icon: HoldIcon, color: 'warning', commentLabel: 'Why is the document needed?', required: true, keep: 'hold',
    help: 'All versions of this document stay out of the archive until the hold is lifted.',
  },
  liftHold: { label: 'Lift legal hold', Icon: HoldIcon, color: 'warning', commentLabel: 'Reason', required: true, keep: 'lift' },
  moveToArchive: {
    label: 'Move to archive', Icon: StoreIcon, color: 'primary', commentLabel: 'Reason', required: true, keep: 'archive',
    help: 'This version leaves the everyday lists. Find it with the filter “In the archive”.',
  },
  takeFromArchive: { label: 'Take out of archive', Icon: StoreIcon, color: 'primary', commentLabel: 'Reason', required: true, keep: 'restore' },
};

const accessLabel = (v) => ACCESS_LEVELS.find((a) => a.value === v)?.label || v;

// Shown in this order; the server says which ones this person can use now.
const BUTTONS = ['submit', 'approve', 'reject', 'publish', 'emergencyCheck', 'review', 'askChange', 'copy', 'askCopy', 'approvers', 'owner', 'emergency', 'obsolete', 'withdraw', 'archive', 'moveToArchive', 'takeFromArchive', 'hold', 'liftHold'];

// ── Helper ─────────────────────────────────────────────────────────────────
const InfoRow = ({ label, value }) => (
  <Box sx={{ display: 'flex', gap: 1.5, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
    <Typography
      variant="caption" color="text.secondary" fontWeight={600}
      sx={{ minWidth: 130, flexShrink: 0 }}
    >
      {label}
    </Typography>
    <Typography variant="caption" sx={{ wordBreak: 'break-word' }}>
      {value ?? <span style={{ opacity: 0.4 }}>—</span>}
    </Typography>
  </Box>
);

// ── Workflow Action Dialog ─────────────────────────────────────────────────
const localToday = () => new Date().toLocaleDateString('en-CA');   // yyyy-mm-dd

const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };

const WorkflowDialog = ({ open, onClose, actionKey, onConfirm, busy, error, doc }) => {
  const [comment, setComment] = useState('');
  const [date,    setDate]    = useState('');
  const act = ACTIONS[actionKey];
  const [choice, setChoice] = useState('');
  // A review that asks for something needs no date; a refusal needs its reason.
  const asksForMore = actionKey === 'review' && choice !== 'NO_CHANGE';
  const needsText = act?.required || (actionKey === 'emergencyCheck' && choice === 'no');

  const [options, setOptions] = useState(null);   // people to choose from; null while loading
  const [people,  setPeople]  = useState([]);
  const [reviewerOptions, setReviewerOptions] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const twoSteps = !!(act?.reviewers && doc?.reviewStep);
  const reviewing = doc?.step === 'REVIEW' && actionKey !== 'owner';

  const planned = doc?.effectiveDate ? String(doc.effectiveDate).slice(0, 10) : '';
  useEffect(() => {
    if (!open || !act) return;
    setComment(''); setChoice(act.choices?.[0][0] || ''); setPeople([]); setOptions(null); setReviewers([]);
    setDate(actionKey === 'publish' && planned > localToday() ? planned : '');
    if (act.people === 'owner') {
      getDmsPeopleApi().then(({ data }) => setOptions((data?.data || []).filter((p) => p.id !== doc.ownerId))).catch(() => setOptions([]));
    } else if (act.people === 'approvers') {
      setPeople(actionKey === 'approvers' ? (doc.approvers || []) : []);
      if (twoSteps) getApproverCandidatesApi(doc.id, 'REVIEW').then(({ data }) => setReviewerOptions(data?.data || [])).catch(() => setReviewerOptions([]));
      getApproverCandidatesApi(doc.id, actionKey === 'submit' ? 'APPROVAL' : undefined).then(({ data }) => setOptions(data?.data || [])).catch(() => setOptions([]));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, actionKey]);

  if (!act || act.dialog) return null;

  const handleConfirm = () => onConfirm({ comment: comment.trim(), date: asksForMore ? '' : date, people, reviewers, choice });
  const scheduling = actionKey === 'publish' && date > localToday();
  const needed = (actionKey === 'submit' && doc?.approversNeeded) || 1;
  const inOrder = act.people === 'approvers' && !!doc?.inOrder;
  const tooFew = actionKey === 'submit' && (people.length ? people.length < needed : inOrder);
  const incomplete = tooFew || (needsText && !comment.trim()) || (act.dateRequired && !asksForMore && !date)
    || (act.peopleRequired && !people.length);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>{reviewing && actionKey === 'approve' ? 'Reviewed, pass on for approval' : reviewing && actionKey === 'approvers' ? 'Change reviewers' : act.label}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {act.help && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{act.help}</Typography>}
        {act.choices && (
          <TextField select fullWidth size="small" label="Outcome" value={choice} onChange={(e) => setChoice(e.target.value)} sx={{ mb: 2 }}
                     helperText={asksForMore ? `This sends a request to ${choice === 'CHANGE' ? 'change' : 'retire'} the document. Someone else decides it.` : undefined}>
            {act.choices.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
          </TextField>
        )}
        {act.needsDate && !asksForMore && (
          <TextField
            label={act.dateLabel}
            type="date"
            fullWidth size="small"
            InputLabelProps={{ shrink: true }}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required={act.dateRequired}
            inputProps={act.dateRequired ? { min: plusDays(1) } : actionKey === 'emergency' ? { min: localToday(), max: plusDays(30) } : undefined}
            helperText={scheduling
              ? `Becomes effective by itself on ${fmtDocDate(date)}. Until then the current version stays live.` : (act.dateHelp || ' ')}
            sx={{ mb: act.commentLabel ? 2 : 0 }}
          />
        )}
        {actionKey === 'publish' && <NotReady doc={doc} scheduling={scheduling} />}
        {act.commentLabel && (
          <TextField
            label={reviewing && actionKey === 'approve' ? 'Review comments (optional)' : act.commentLabel}
            fullWidth size="small"
            multiline rows={3}
            required={needsText}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        )}
        {twoSteps && (
          <Box sx={{ mt: 2 }}>
            <PeoplePicker multiple numbered={inOrder} options={reviewerOptions.filter((p) => !people.some((x) => x.id === p.id))} value={reviewers} onChange={setReviewers}
                          label="Reviewers (optional)" helperText={`First step. ${inOrder ? 'They review one after another, in this order. ' : ''}Empty: anyone who may review documents can do it.`} />
          </Box>
        )}
        {act.people && (
          <Box sx={{ mt: act.commentLabel ? 2 : 0.5 }}>
            <PeoplePicker
              multiple={act.people === 'approvers'} numbered={inOrder} options={(options || []).filter((p) => !reviewers.some((x) => x.id === p.id))}
              value={act.people === 'approvers' ? people : (people[0] || null)}
              onChange={(v) => setPeople(act.people === 'approvers' ? v : (v ? [v] : []))}
              label={reviewing ? 'Reviewers' : actionKey === 'submit' && inOrder ? 'Approvers' : act.peopleLabel} required={act.peopleRequired || (actionKey === 'submit' && inOrder)}
              helperText={options && !options.length ? 'Nobody can be chosen. An admin gives people the permission for this step.'
                : inOrder ? `${needed > 1 ? `Choose at least ${needed}. ` : ''}They decide one after another, in this order.`
                  : needed > 1 ? `Everyone you choose must approve, at least ${needed} people. Empty: any ${needed} who may approve documents.` : act.peopleHelp}
            />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button
          variant="contained"
          color={act.color}
          onClick={handleConfirm}
          disabled={busy || incomplete}
          startIcon={busy ? <CircularProgress size={16} /> : <act.Icon />}
        >
          {busy ? 'Processing…' : scheduling ? 'Schedule' : reviewing && actionKey === 'approve' ? 'Pass on' : reviewing && actionKey === 'approvers' ? 'Save' : act.label}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── Main Drawer ────────────────────────────────────────────────────────────
// The buttons come from the server (doc.actions), so they always match what it allows.
const Fact = ({ label, children }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary" component="div" sx={{ fontWeight: 600, letterSpacing: '.02em' }}>{label}</Typography>
    <Box sx={{ fontSize: 14, fontWeight: 600, mt: 0.25 }}>{children ?? <span style={{ opacity: 0.4 }}>—</span>}</Box>
  </Box>
);

const daysTo = (iso) => Math.round((new Date(`${String(iso).slice(0, 10)}T00:00:00`) - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 864e5);
const DocumentDetailDrawer = ({ open, onClose, docId, startTab, onUpdated, onOpenDoc, onOpenChange }) => {
  useDocTypes();   // names of the types
  const [doc,          setDoc]          = useState(null);
  const [versions,     setVersions]     = useState([]);
  const [approvals,    setApprovals]    = useState([]);
  const [readers,      setReaders]      = useState([]);
  const [reviews,      setReviews]      = useState([]);
  const [copies,       setCopies]       = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [tab,          setTab]          = useState('details');

  // Workflow action
  const [actionKey,    setActionKey]    = useState(null);
  const [actionOpen,   setActionOpen]   = useState(false);
  const [actionBusy,   setActionBusy]   = useState(false);
  const [actionError,  setActionError]  = useState(null);

  // New version dialog
  const [newVerOpen,   setNewVerOpen]   = useState(false);
  const [editOpen,     setEditOpen]     = useState(false);
  const [writing,      setWriting]      = useState(false);
  const [reading,      setReading]      = useState(null);   // download to confirm as read
  const [viewing,      setViewing]      = useState(false);
  const [pdfOpen,      setPdfOpen]      = useState(false);
  const [copy,         setCopy]         = useState(null);   // copy shown in detail

  // Download
  const [downloading,  setDownloading]  = useState(false);
  const [dlError,      setDlError]      = useState(null);

  // ── Fetch ──────────────────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    if (!docId) return;
    setLoading(true);
    try {
      const { data } = await getDocumentByIdApi(docId);
      const d = data?.data;
      setDoc(d);
      const history = !!d?.actions?.includes('history');
      const get = (wanted, call) => (wanted ? call().then((r) => r.data?.data || []).catch(() => []) : []);
      const [v, a, r, rv, c] = await Promise.all([
        get(history, () => getDocumentVersionsApi(d.docNumber)),
        get(history, () => getDocumentApprovalsApi(docId)),
        get(history, () => getDocumentReadersApi(docId)),
        get(history, () => getDocumentReviewsApi(docId)),
        get(d?.actions?.includes('copies'), () => getDocumentCopiesApi(docId)),
      ]);
      setVersions(v); setApprovals(a); setReaders(r); setReviews(rv); setCopies(c);
    } catch (_) { setDoc(null); }
    finally { setLoading(false); }
  }, [docId]);

  useEffect(() => {
    if (open && docId) { setTab(startTab || 'details'); fetchAll(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, docId, fetchAll]);

  // ── Download ───────────────────────────────────────────────────────────
  const askToConfirm = (logId) => setReading({ logId, ref: `${doc.docNumber} v${doc.version}`, title: doc.title });

  const handleDownload = async (kind) => {
    if (!doc) return;
    setDownloading(true);
    setDlError(null);
    try {
      const res = await downloadDocumentApi(doc.id, kind);
      saveDocumentDownload(res, (kind === 'SOURCE' && doc.sourceFilename) || doc.originalFilename || `${doc.docNumber}-v${doc.version}.pdf`);
      const logId = res.headers?.['x-download-log-id'];
      if (logId) {
        setDoc((d) => ({ ...d, readLogId: Number(logId) }));
        askToConfirm(logId);
      }
    } catch (err) {
      setDlError(await blobErrorMessage(err, 'Download failed. Please try again.'));
    } finally {
      setDownloading(false);
    }
  };

  // ── Workflow action ────────────────────────────────────────────────────
  const openAction = (key) => {
    setActionKey(key);
    setActionError(null);
    setActionOpen(true);
  };

  const handleActionConfirm = async ({ comment, date, people, reviewers, choice }) => {
    if (!doc) return;
    setActionBusy(true);
    setActionError(null);
    try {
      switch (actionKey) {
        case 'submit':
          await submitDocumentApi(doc.id, { comments: comment || undefined, approverIds: people.map((p) => p.id), reviewerIds: reviewers.map((p) => p.id) });
          break;
        case 'approve':
          await approveDocumentApi(doc.id, { comments: comment || undefined });
          break;
        case 'reject':
          await rejectDocumentApi(doc.id, { comments: comment });
          break;
        case 'publish':
          await publishDocumentApi(doc.id, { effectiveDate: date || localToday() });
          break;
        case 'obsolete':
          await obsoleteDocumentApi(doc.id, { reason: comment });
          break;
        case 'withdraw':
          await withdrawDocumentApi(doc.id, { reason: comment });
          break;
        case 'approvers':
          await changeApproversApi(doc.id, people.map((p) => p.id));
          break;
        case 'owner':
          await changeOwnerApi(doc.id, people[0].id, comment);
          break;
        case 'review':
          await reviewDocumentApi(doc.id, { nextReviewDate: date || undefined, comments: comment, outcome: choice });
          break;
        case 'emergency':
          await releaseInEmergencyApi(doc.id, { reason: comment, checkBy: date || undefined });
          break;
        case 'emergencyCheck':
          await checkEmergencyApi(doc.id, choice === 'yes', comment);
          break;
        case 'archive':
          saveDocumentDownload(await downloadArchivedApi(doc.id, comment), doc.originalFilename || `${doc.docNumber}-v${doc.version}`);
          break;
        case 'hold': case 'liftHold': case 'moveToArchive': case 'takeFromArchive':
          await keepDocumentApi(doc, ACTIONS[actionKey].keep, comment);
          break;
        default: break;
      }
      setActionOpen(false);
      fetchAll();
      onUpdated?.(actionKey === 'obsolete' || (actionKey === 'review' && choice !== 'NO_CHANGE') ? 'Request sent. Someone else decides it.' : undefined);
    } catch (err) {
      setActionError(await blobErrorMessage(err, 'Action failed.'));
    } finally {
      setActionBusy(false);
    }
  };

  const changed = (text) => { fetchAll(); onUpdated?.(text); };

  const [comparing, setComparing] = useState(null);   // ids of two versions
  const toggleFavourite = async () => {
    const on = !doc.favourite;
    setDoc((d) => ({ ...d, favourite: on }));
    try { await markFavouriteApi(doc.docNumber, on); onUpdated?.(on ? 'Added to your favourites.' : 'Removed from your favourites.'); }
    catch (_) { setDoc((d) => ({ ...d, favourite: !on })); }
  };

  // ── Render helpers ─────────────────────────────────────────────────────
  const can = (key) => !!doc?.actions?.includes(key);
  const buttons = BUTTONS.filter(can).filter((key) => key !== 'submit' || !doc.needsPdf);   // the PDF comes first
  const reviewing = doc?.step === 'REVIEW';
  const closed = ['OBSOLETE', 'SUPERSEDED', 'WITHDRAWN'].includes(doc?.status);
  const tags = doc?.tags ? String(doc.tags).split(',').map((t) => t.trim()).filter(Boolean) : [];
  const reviewLeft = doc?.reviewDate ? daysTo(doc.reviewDate) : null;

  return (
    <>
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        PaperProps={{ sx: { width: { xs: '100%', sm: 540 } } }}
      >
        {/* ── Header ── */}
        <Box sx={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          p: 2.5, borderBottom: '1px solid', borderColor: 'divider',
        }}>
          <Box sx={{ flex: 1, mr: 1, minWidth: 0 }}>
            {loading || !doc ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CircularProgress size={16} />
                <Typography variant="body2" color="text.secondary">Loading…</Typography>
              </Box>
            ) : (
              <>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                  <Typography variant="caption" color="primary.main" fontFamily="monospace" fontWeight={700}>
                    {doc.docNumber} · v{doc.version}
                  </Typography>
                  <StatusChip status={doc.scheduled ? 'SCHEDULED' : doc.status} />
                  {doc.status === 'EFFECTIVE' && (
                    <Chip label="Master copy" size="small" variant="outlined" color="primary" sx={{ fontSize: '0.68rem' }} />
                  )}
                  {doc.isControlled && (
                    <Chip label="Controlled" size="small" variant="outlined" color="warning" sx={{ fontSize: '0.68rem' }} />
                  )}
                </Box>
                <Typography variant="h6" fontWeight={800} sx={{ lineHeight: 1.3 }}>
                  {doc.title}
                </Typography>
              </>
            )}
          </Box>
          {doc && !loading && (
            <Tooltip title={doc.favourite ? 'Remove from my favourites' : 'Add to my favourites'}>
              <IconButton onClick={toggleFavourite} size="small" sx={{ flexShrink: 0 }} aria-label={doc.favourite ? 'Remove from my favourites' : 'Add to my favourites'}>
                {doc.favourite ? <StarIcon fontSize="small" color="warning" /> : <StarOffIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          )}
          <IconButton onClick={onClose} size="small" sx={{ flexShrink: 0 }} aria-label="Close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {doc && !loading && (
          <>
            {/* ── Action buttons ── */}
            {/* ── Key facts ── */}
            <Box sx={{ px: 2.5, py: 2, display: 'grid', gap: 2, gridTemplateColumns: 'repeat(3, minmax(0,1fr))',
                       borderBottom: '1px solid', borderColor: 'divider' }}>
              <Fact label="Type">{categoryLabel(doc.category)}</Fact>
              <Fact label="Owner">{doc.ownerName}</Fact>
              <Fact label="Department">{doc.department || null}</Fact>
              <Fact label="Effective">{doc.effectiveDate ? formatDate(doc.effectiveDate) : null}</Fact>
              <Fact label="Next review">
                {doc.status === 'EFFECTIVE' && doc.reviewDate
                  ? <ReviewCell date={doc.reviewDate} daysLeft={reviewLeft} />
                  : (doc.reviewDate ? formatDate(doc.reviewDate) : null)}
              </Fact>
              <Fact label="Expires">{doc.expiryDate ? formatDate(doc.expiryDate) : 'No expiry'}</Fact>
            </Box>
            {doc.status === 'REJECTED' && doc.rejectionReason && (
              <Alert severity="error" sx={{ mx: 2.5, mt: 1.5 }}><strong>Returned:</strong> {doc.rejectionReason}</Alert>
            )}

            {doc.scheduled && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>
                Approved. Becomes effective by itself on <strong>{fmtDocDate(doc.effectiveDate)}</strong>.
              </Alert>
            )}
            {doc.currentId && (
              <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}
                     action={<Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={() => onOpenDoc?.(doc.currentId)}>Open v{doc.currentVersion}</Button>}>
                Don't work with this version. Version {doc.currentVersion} is the current one.
              </Alert>
            )}
            {closed && !doc.currentId && doc.status !== 'WITHDRAWN' && (
              <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}>Don't work with this version. The document is no longer in use.</Alert>
            )}
            {doc.emergencyCheckBy && (
              <Alert severity="error" sx={{ mx: 2.5, mt: 1.5 }}>
                <strong>Released in an emergency by {doc.emergencyByName}, not approved yet.</strong> {doc.emergencyReason} Approval due {fmtDocDate(doc.emergencyCheckBy)}.
              </Alert>
            )}
            {doc.holdReason && (
              <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}><strong>On legal hold</strong> since {formatDate(doc.holdSince)}, placed by {doc.holdByName}: {doc.holdReason}</Alert>
            )}
            {doc.archivedAt && <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>In the archive since {formatDate(doc.archivedAt)}, moved by {doc.archivedByName}.</Alert>}
            {doc.temporary && !closed && (
              <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}>Temporary instruction, valid until {fmtDocDate(doc.expiryDate)}.</Alert>
            )}
            {doc.releaseProblem && <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}>{doc.releaseProblem}</Alert>}
            {!doc.hasFile && doc.sourceLink && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}
                     action={<Button color="inherit" size="small" href={doc.sourceLink} target="_blank" rel="noopener noreferrer">Open</Button>}>This document is kept online by its publisher.</Alert>
            )}
            {!doc.hasFile && doc.paperLocation && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>The original is on paper: {doc.paperLocation}</Alert>
            )}
            {doc.missingDetails?.length > 0 && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>Before you send it for review, add: {doc.missingDetails.join(', ')}.</Alert>
            )}
            {doc.status === 'UNDER_REVIEW' && (
              <Alert severity={doc.stepDueOn && daysTo(doc.stepDueOn) < 0 ? 'warning' : 'info'} sx={{ mx: 2.5, mt: 1.5 }}>
                {reviewing ? 'In review before the approval' : 'Waiting for approval'}
                {doc.approvers?.length > 0 && (doc.inOrder ? ` by ${doc.approvers[0].name}${doc.approvers.length > 1 ? `, then ${doc.approvers.slice(1).map((a) => a.name).join(', ')}` : ''}`
                  : ` by ${doc.approvers.map((a) => a.name).join(', ')}`)}
                {!reviewing && doc.approversNeeded > 1 && ` (${doc.approvalsGiven || 0} of ${Math.max(doc.approversNeeded, (doc.approvalsGiven || 0) + (doc.approvers?.length || 0))} approvals)`}
                {doc.stepDueOn && `, due ${fmtDocDate(doc.stepDueOn)}`}.
              </Alert>
            )}
            {closed && doc.closingReason && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}><strong>{doc.status === 'WITHDRAWN' ? 'Withdrawn' : 'Obsolete'}:</strong> {doc.closingReason}</Alert>
            )}
            {doc.status === 'UNDER_REVIEW' && can('reject') && doc.authoredByMe && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>You uploaded this version, so someone else must {reviewing ? 'review' : 'approve'} it.</Alert>
            )}
            {can('history') && doc.newVersionProblem && doc.status === 'EFFECTIVE' && (
              <Alert severity="info" sx={{ mx: 2.5, mt: 1.5 }}>{doc.newVersionProblem}</Alert>
            )}
            {doc.readersAsked > 0 && (
              <Alert severity={doc.readersDone < doc.readersAsked ? 'warning' : 'success'} sx={{ mx: 2.5, mt: 1.5 }}>
                {doc.readersDone} of {doc.readersAsked} {doc.readersAsked === 1 ? 'person has' : 'people have'} read this version. Everyone on the reading list can read it before it is effective.
              </Alert>
            )}
            {doc.readRequired && (doc.readAcknowledgedAt ? (
              <Alert severity="success" sx={{ mx: 2.5, mt: 1.5 }}>You confirmed reading this version on {formatDate(doc.readAcknowledgedAt)}.</Alert>
            ) : (
              <Alert severity="warning" sx={{ mx: 2.5, mt: 1.5 }}
                     action={doc.readLogId && (
                       <Button color="inherit" size="small" onClick={() => askToConfirm(doc.readLogId)}>Confirm reading</Button>
                     )}>
                {doc.readDueOn ? `Please read this version and confirm it by ${fmtDocDate(doc.readDueOn)}.${doc.status === 'APPROVED' ? ' It is not in use yet; the current version still applies.' : ''}`
                  : doc.readLogId ? 'You have not confirmed reading this version.' : 'Controlled document: read it, then confirm.'}
              </Alert>
            ))}

            {['edit', 'write', 'pdf', 'newVersion', 'download', 'original', 'source', 'view', ...BUTTONS].some(can) && (
              <Box sx={{
                px: 2.5, py: 1.5,
                display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center',
                borderBottom: '1px solid', borderColor: 'divider',
                bgcolor: 'grey.50',
              }}>
                {can('edit') && (
                  <Button size="small" variant="outlined" startIcon={<EditIcon fontSize="small" />}
                          onClick={() => setEditOpen(true)} sx={{ fontSize: '0.75rem' }}>
                    {can('write') ? 'Edit details' : 'Edit'}
                  </Button>
                )}
                {can('write') && (
                  <Button size="small" variant="outlined" startIcon={<EditIcon fontSize="small" />} onClick={() => setWriting(true)} sx={{ fontSize: '0.75rem' }}>Edit text</Button>
                )}
                {can('pdf') && (
                  <Button size="small" variant={doc.needsPdf ? 'contained' : 'outlined'} startIcon={<UploadIcon fontSize="small" />} onClick={() => setPdfOpen(true)} sx={{ fontSize: '0.75rem' }}>
                    {doc.needsPdf ? 'Add PDF' : 'Replace PDF'}
                  </Button>
                )}
                {buttons.map((key) => {
                  const a = ACTIONS[key];
                  return (
                    <Button
                      key={key}
                      size="small"
                      variant="outlined"
                      color={a.color}
                      startIcon={<a.Icon fontSize="small" />}
                      onClick={() => openAction(key)}
                      sx={{ fontSize: '0.75rem' }}
                    >
                      {key === 'publish' && doc.scheduled ? 'Change effective date'
                        : key === 'approve' && reviewing ? 'Reviewed, pass on'
                        : key === 'approvers' && reviewing ? 'Change reviewers' : a.label}
                    </Button>
                  );
                })}
                {can('newVersion') && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    startIcon={<NewVersionIcon fontSize="small" />}
                    onClick={() => setNewVerOpen(true)}
                    sx={{ fontSize: '0.75rem' }}
                  >
                    {doc.status === 'REJECTED' ? 'Upload corrected version' : 'New version'}
                  </Button>
                )}
                <Box sx={{ flex: 1 }} />
                {can('source') && (
                  <Button size="small" disabled={downloading} onClick={() => handleDownload('SOURCE')}>Source file</Button>
                )}
                {can('original') && (
                  <Button size="small" disabled={downloading} onClick={() => handleDownload('ORIGINAL')}>Original file</Button>
                )}
                {can('view') && (
                  <Button size="small" variant="outlined" startIcon={<ViewIcon fontSize="small" />} onClick={() => setViewing(true)}>Read</Button>
                )}
                {can('download') && <Tooltip title={downloading ? 'Downloading…' : 'Download'}>
                  <span>
                    <Button
                      size="small"
                      variant="contained"
                      color="primary"
                      startIcon={downloading ? <CircularProgress size={14} color="inherit" /> : <DownloadIcon fontSize="small" />}
                      onClick={() => handleDownload('MARKED')}
                      disabled={downloading}
                    >
                      {doc.status === 'EFFECTIVE' && can('view') ? 'Uncontrolled copy' : 'Download'}
                    </Button>
                  </span>
                </Tooltip>}
              </Box>
            )}

            {dlError && (
              <Alert severity="error" sx={{ mx: 2.5, mt: 1.5 }} onClose={() => setDlError(null)}>
                {dlError}
              </Alert>
            )}

            {/* ── Tabs ── */}
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
                {[
                  ['details', 'Details', true],
                  ['versions', 'Versions', can('history')],
                  ['approvals', 'Approvals', can('history')],
                  ['readers', 'Readers', can('history')],
                  ['related', 'Related', true],
                  ['reviews', 'Reviews', reviews.length > 0],
                  ['copies', 'Copies', copies.length > 0],
                ].filter((t) => t[2]).map(([key, label]) => (
                  <Tab key={key} value={key} label={label} sx={{ minHeight: 44, minWidth: 0, px: 1.25, fontSize: '0.8rem', textTransform: 'none' }} />
                ))}
              </Tabs>
            </Box>

            <Box sx={{ flex: 1, overflow: 'auto', p: 2.5 }}>
              {/* ── Tab 0: Details ── */}
              {tab === 'details' && (
                <Box>
                  <InfoRow label="Document number" value={doc.docNumber} />
                  <InfoRow label="Version"         value={`v${doc.version}`} />
                  <InfoRow label="Access level"    value={accessLabel(doc.accessLevel)} />
                  {[['Publisher', doc.publisher], ['Edition', doc.edition], ['Link', doc.sourceLink && <a href={doc.sourceLink} target="_blank" rel="noopener noreferrer">{doc.sourceLink}</a>],
                    ['Site', doc.site], ['Process', doc.process], ['Risk level', riskLabel(doc.riskLevel)], ['Retention category', doc.retentionCategory]]
                    .filter(([, v]) => v).map(([label, value]) => <InfoRow key={label} label={label} value={value} />)}
                  {doc.closedOn && <InfoRow label="Closed on" value={fmtDocDate(doc.closedOn)} />}
                  {doc.retainUntil && <InfoRow label="Keep until" value={fmtDocDate(doc.retainUntil)} />}
                  <InfoRow label="Controlled document" value={doc.isControlled ? 'Yes, readers confirm that they read it' : 'No'} />
                  <InfoRow label="Author"          value={doc.authorName} />
                  {doc.submittedAt && <InfoRow label="Sent for review" value={`${formatDate(doc.submittedAt)} by ${doc.submittedByName}${doc.submissionComment ? `: ${doc.submissionComment}` : ''}`} />}
                  <InfoRow label="Approved by"     value={doc.approvedByName ? `${doc.approvedByName}, ${formatDate(doc.approvedAt)}` : null} />
                  <InfoRow label="File"            value={doc.originalFilename ? `${doc.originalFilename} (${doc.fileSizeHuman || '—'})` : null} />
                  {doc.sourceFilename && <InfoRow label="Source file" value={`${doc.sourceFilename} (${doc.sourceSizeHuman})`} />}
                  <InfoRow label="Downloads"       value={doc.downloadCount ?? 0} />
                  <InfoRow label="Created"         value={`${formatDate(doc.createdAt)}${doc.createdBy ? ` by ${doc.createdBy}` : ''}`} />
                  <InfoRow label="Last updated"    value={formatDate(doc.updatedAt)} />
                  {doc.description && (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        Description
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>{doc.description}</Typography>
                    </Box>
                  )}
                  {doc.changeSummary && (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        Change summary
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>{doc.changeSummary}</Typography>
                    </Box>
                  )}
                  {tags.length > 0 && (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ mb: 0.5, display: 'block' }}>
                        Tags
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                        {tags.map((t) => <Chip key={t} label={t} size="small" variant="outlined" />)}
                      </Box>
                    </Box>
                  )}
                </Box>
              )}

              {/* ── Tab 1: Versions ── */}
              {tab === 'versions' && (
                <Box>
                  {versions.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                      No version history available.
                    </Typography>
                  ) : (
                    <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1.5 }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            {['Version', 'Status', 'Author', 'Created', 'Change summary', ''].map((h) => (
                              <TableCell key={h} sx={{ fontWeight: 600, bgcolor: 'grey.50', whiteSpace: 'nowrap' }}>
                                {h}
                              </TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {versions.map((v) => {
                            const isCurrent = v.id === doc.id;
                            return (
                              <TableRow key={v.id} hover={!isCurrent} onClick={() => !isCurrent && onOpenDoc?.(v.id)}
                                        sx={{ bgcolor: isCurrent ? 'primary.50' : 'inherit', cursor: isCurrent ? 'default' : 'pointer' }}>
                                <TableCell>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                    <Typography variant="body2" fontWeight={600}>v{v.version}</Typography>
                                    {isCurrent && <Chip label="this one" size="small" color="primary" sx={{ fontSize: '0.6rem', height: 16 }} />}
                                  </Box>
                                </TableCell>
                                <TableCell>
                                  <StatusChip status={v.status} />
                                </TableCell>
                                <TableCell>
                                  <Typography variant="caption">
                                    {v.authorName || '—'}
                                  </Typography>
                                </TableCell>
                                <TableCell>
                                  <Typography variant="caption">{formatDate(v.createdAt)}</Typography>
                                </TableCell>
                                <TableCell sx={{ maxWidth: 160 }}>
                                  <Typography variant="caption" noWrap>{v.changeSummary || '—'}</Typography>
                                </TableCell>
                                <TableCell align="right">
                                  {!isCurrent && <Button size="small" onClick={(e) => { e.stopPropagation(); setComparing([v.id, doc.id]); }}>Compare</Button>}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </Box>
              )}

              {/* ── Tab 2: Approvals ── */}
              {tab === 'approvals' && (
                <Box>
                  {approvals.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                      No approval records yet.
                    </Typography>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                      {approvals.map((a, i) => {
                        const isApproved = a.decision === 'APPROVED';
                        return (
                          <Paper key={a.id ?? i} variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                              <Typography variant="body2" fontWeight={600}>
                                {a.step === 'REVIEW' ? 'Review: ' : 'Approval: '}{a.approverName || `Approver #${i + 1}`}
                                {a.decidedByName && ` (${a.decidedByName} stood in)`}
                                {a.reviewCycle > 1 && <Typography component="span" variant="caption" color="text.secondary"> · review round {a.reviewCycle}</Typography>}
                              </Typography>
                              <Chip
                                label={isApproved ? 'Approved' : a.decision === 'REJECTED' ? 'Returned' : a.decision === 'WITHDRAWN' ? 'No longer needed' : 'Waiting'}
                                size="small"
                                color={isApproved ? 'success' : a.decision === 'REJECTED' ? 'error' : 'default'}
                              />
                            </Box>
                            {a.comments && (
                              <Typography variant="caption" color="text.secondary">
                                "{a.comments}"
                              </Typography>
                            )}
                            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
                              {formatDate(a.decidedAt || a.createdAt)}
                            </Typography>
                          </Paper>
                        );
                      })}
                    </Box>
                  )}
                </Box>
              )}

              {tab === 'readers' && <ReadingTab doc={doc} readers={readers} onChanged={(text) => onUpdated?.(text)} />}

              {tab === 'reviews' && reviews.map((r) => (
                <Paper key={r.id} variant="outlined" sx={{ p: 1.5, borderRadius: 1.5, mb: 1.5 }}>
                  <Typography variant="body2" fontWeight={600}>{{ CHANGE: 'Change needed', RETIRE: 'No longer needed' }[r.outcome] || 'No change needed'} · {r.reviewedByName}</Typography>
                  <Typography variant="body2" sx={{ my: 0.5 }}>{r.comments}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Reviewed {formatDate(r.reviewedAt)}{r.dueDate ? ` · was due ${fmtDocDate(r.dueDate)}` : ''} · next review {fmtDocDate(r.nextReviewDate)}
                  </Typography>
                </Paper>
              ))}

              {tab === 'related' && <RelatedTab doc={doc} onOpenDoc={onOpenDoc} onOpenChange={onOpenChange} />}
              {tab === 'copies' && <CopyTable copies={copies} onOpen={setCopy} />}
            </Box>
          </>
        )}

        {!doc && !loading && (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <Typography variant="body2">This document can't be opened. It may not be available to you.</Typography>
          </Box>
        )}
      </Drawer>

      {/* ── Workflow Action Dialog ── */}
      <WorkflowDialog
        open={actionOpen}
        onClose={() => setActionOpen(false)}
        actionKey={actionKey}
        onConfirm={handleActionConfirm}
        busy={actionBusy}
        error={actionError}
        doc={doc}
      />

      <IssueCopyDialog open={actionOpen && actionKey === 'copy'} doc={doc} onClose={() => setActionOpen(false)} onDone={changed} />
      <AskCopyDialog open={actionOpen && actionKey === 'askCopy'} doc={doc} onClose={() => setActionOpen(false)} onDone={changed} />
      <AskChangeDialog open={actionOpen && actionKey === 'askChange'} doc={doc} onClose={() => setActionOpen(false)} onDone={changed} />
      <CopyDialog copy={copy} onClose={() => setCopy(null)} onChanged={changed} />
      <DocumentViewer canPrint={can('print')} doc={viewing ? doc : null} onClose={(logId) => {
        setViewing(false);
        if (logId) { setDoc((d) => ({ ...d, readLogId: Number(logId) })); askToConfirm(logId); }
      }} />

      <CompareDialog ids={comparing} title={doc?.title} onClose={() => setComparing(null)} />
      <ReadConfirmDialog reading={reading} onClose={() => setReading(null)} onConfirmed={fetchAll} />

      <WriteDialog doc={writing ? doc : null} onClose={() => setWriting(false)} onSaved={() => { fetchAll(); onUpdated?.('Text saved.'); }} />

      <PdfDialog open={pdfOpen} doc={doc} onClose={() => setPdfOpen(false)} onDone={changed} />

      {/* ── Edit draft ── */}
      <UploadDocumentDialog open={editOpen} onClose={() => setEditOpen(false)} editing={doc}
                            onUploaded={() => { fetchAll(); onUpdated?.(); }} />

      {/* ── New Version Dialog ── */}
      <UploadDocumentDialog
        open={newVerOpen}
        onClose={() => setNewVerOpen(false)}
        newVersionFor={doc}
        onUploaded={() => {
          setNewVerOpen(false);
          fetchAll();
          onUpdated?.();
        }}
      />
    </>
  );
};

export default DocumentDetailDrawer;
