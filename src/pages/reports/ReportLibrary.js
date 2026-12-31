import React, { useEffect, useState } from 'react';
import {
  Box, Typography, Button, ButtonBase, MenuItem, Select, TextField, Dialog, DialogTitle, DialogContent,
  DialogActions, Autocomplete, CircularProgress, Alert, FormControl, InputLabel, Tooltip,
} from '@mui/material';
import {
  TableChartOutlined as SheetIcon, PictureAsPdfOutlined as PdfIcon, ArticleOutlined as RecordIcon,
  Inventory2Outlined as BundleIcon, SchoolOutlined as TrainingIcon, ManageSearchOutlined as TrailIcon,
  AssessmentOutlined as ReviewIcon, ArrowForward as GoIcon,
} from '@mui/icons-material';
import { useAuth } from '../../store/AuthContext';
import apiClient from '../../api/axios';
import { exportQmsLogReportApi, exportQmsSummaryReportApi, downloadBlob } from '../../api/qmsReportsApi';
import { exportAuditCsvApi } from '../../api/auditApi';
import { exportLmsComplianceCsvApi } from '../../api/lmsApi';
import { Panel } from '../../components/ui';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../utils/constants';
import { getCustomReportFieldsApi } from '../../api/customReportApi';

// Ready-made reports beyond quality events. Each opens the report builder
// on a starting point (CustomReportsPage SOURCE_UI template keys), where it
// can be adjusted and downloaded as Excel.
const MORE_REPORTS = [
  { title: 'Quality logs', subtitle: 'Every record with all its dates, action plans and extensions', items: [
    ['QMS_CHANGE_LOG', 'log-change', 'Change control log'], ['QMS_CAPA_LOG', 'log-capa', 'CAPA log'], ['QMS_DEVIATION_LOG', 'log-deviation', 'Deviation log'],
    ['QMS_ACTIONS', 'log-actions', 'Action plan log'], ['QMS_ACTIONS', 'log-actions-late', 'Overdue action plans'], ['QMS_EXTENSIONS', 'log-extensions', 'Extension log'],
  ] },
  { title: 'People & access', subtitle: 'Accounts, password changes, roles and permissions', items: [
    ['USERS', 'users-all', 'All users'], ['USERS', 'users-disabled', 'Disabled users'],
    ['USERS', 'users-new', 'New users this month'], ['USERS', 'users-pw-changed', 'Password changes (30 days)'],
    ['PERMISSIONS', 'perm-who', 'Who has which permission'], ['ROLE_PERMISSIONS', 'roles-def', 'What each role allows'],
  ] },
  { title: 'Documents', subtitle: 'Controlled documents and who downloaded them', items: [
    ['DOCUMENTS', 'docs-effective', 'Effective documents'], ['DOCUMENTS', 'docs-review', 'Reviews due in 30 days'],
    ['DOCUMENT_DOWNLOADS', 'dl-recent', 'Downloads (30 days)'], ['DOCUMENT_DOWNLOADS', 'dl-unack', 'Not yet acknowledged'],
    ['DOCUMENT_APPROVALS', 'ap-late', 'Late reviews and approvals'], ['DOCUMENT_APPROVALS', 'ap-time', 'Reviews and approvals with their time'],
    ['DOCUMENTS', 'docs-external', 'External documents'], ['DOCUMENTS', 'docs-emergency', 'Emergency releases'],
    ['DOCUMENT_READINGS', 'rd-late', 'Overdue reading'], ['DOCUMENT_READINGS', 'rd-all', 'Reading progress'],
    ['DOCUMENT_CHANGES', 'ch-open', 'Running change requests'], ['DOCUMENT_CHANGES', 'ch-all', 'Change request register'],
    ['DOCUMENT_COPIES', 'cp-open', 'Outstanding copies'], ['DOCUMENT_COPIES', 'cp-overdue', 'Overdue copies'],
    ['DOCUMENT_COPIES', 'cp-recall', 'Recalled copies and their outcome'], ['DOCUMENT_COPIES', 'cp-replaced', 'Replacement copies'],
  ] },
  { title: 'Training', subtitle: 'Assignments, completions and certificates', items: [
    ['TRAINING', 'tr-overdue', 'Overdue training'], ['TRAINING', 'tr-done', 'Completed this year'],
    ['TRAINING', 'tr-person', 'Training record per person'], ['CERTIFICATES', 'cert-expiring', 'Certificates expiring'],
    ['PROGRAMS', 'prog-compliance', 'Compliance by programme'],
  ] },
  { title: 'Audit trail', subtitle: 'Who did what, filtered the way an inspector asks', items: [
    ['AUDIT_TRAIL', 'audit-failed-login', 'Failed sign-ins'], ['AUDIT_TRAIL', 'audit-changes', 'Changes and deletions'],
    ['AUDIT_TRAIL', 'audit-approvals', 'Approvals and rejections'],
  ] },
];

/*
 * Report library (redesign 2026-12-19): the standard, ready-made reports an
 * inspector or management review asks for, one click each. Saved / scheduled
 * custom reports live in their own view.
 */

export const QMS_MODULES = [
  { code: 'CAPA',             label: 'CAPA',             path: 'capa',            blurb: 'Corrective and preventive actions' },
  { code: 'DEVIATION',        label: 'Deviation',        path: 'deviations',      blurb: 'Planned and unplanned deviations' },
  { code: 'CHANGE_CONTROL',   label: 'Change control',   path: 'change-controls', blurb: 'Changes to process, equipment, documents' },
  { code: 'INCIDENT',         label: 'Incident',         path: 'incidents',       blurb: 'Safety and quality incidents' },
  { code: 'MARKET_COMPLAINT', label: 'Market complaint', path: 'complaints',      blurb: 'Customer and market complaints' },
];

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'ytd', label: 'This year' },
  { value: '365', label: 'Last 12 months' },
];
const iso = (d) => d.toISOString().slice(0, 10);
const periodRange = (p) => {
  const to = new Date();
  const from = p === 'ytd' ? new Date(to.getFullYear(), 0, 1) : new Date(Date.now() - Number(p) * 864e5);
  return { from: iso(from), to: iso(to) };
};

/** A small "file type" action button: icon + label + format tag. */
const ReportButton = ({ icon, label, format, onClick, busy, disabled, hint }) => (
  <Tooltip title={hint || ''}>
    <span>
      <ButtonBase onClick={onClick} disabled={busy || disabled}
                  sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.25, px: 1.25, py: 1, borderRadius: '10px',
                        border: '1px solid #EEF0F4', bgcolor: '#FAFBFD', textAlign: 'left',
                        opacity: disabled ? 0.5 : 1, '&:hover': { bgcolor: '#F1F5FD', borderColor: '#D6E2FA' } }}>
        <Box sx={{ color: format === 'PDF' ? '#B91C1C' : format === 'ZIP' ? '#6B7280' : '#047857', display: 'flex' }}>
          {busy ? <CircularProgress size={18} /> : icon}
        </Box>
        <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>{label}</Typography>
        <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', letterSpacing: '.04em' }}>{format}</Typography>
      </ButtonBase>
    </span>
  </Tooltip>
);

const blobError = async (err, fallback) => {
  const data = err?.response?.data;
  if (err?.response?.status === 403) return 'You do not have permission for this report.';
  if (data instanceof Blob) {
    try { const j = JSON.parse(await data.text()); return j.message || fallback; } catch { return fallback; }
  }
  return data?.message || fallback;
};

/* ── Single-record picker (PDF form or evidence bundle) ─────────────────── */

const RecordReportDialog = ({ open, onClose, module, kind, onDone, onError }) => {
  const [mod, setMod] = useState(module);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { if (open) { setMod(module); setRecord(null); setQuery(''); setErr(null); } }, [open, module]);
  const m = QMS_MODULES.find((x) => x.code === mod) || QMS_MODULES[0];

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      apiClient.get(`/api/v1/qms/${m.path}`, { params: { page: 0, size: 25, search: query || undefined } })
        .then(({ data }) => { if (!cancelled) setOptions(data?.data?.content || data?.content || []); })
        .catch(() => { if (!cancelled) setOptions([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [open, m.path, query]);

  const run = async () => {
    if (!record) return;
    setBusy(true); setErr(null);
    try {
      const res = kind === 'bundle'
        ? await apiClient.get(`/api/v1/audit/evidence/${m.code}/${record.id}`, { responseType: 'blob' })
        : await apiClient.get(`/api/v1/qms/${m.path}/${record.id}/report.pdf`, { responseType: 'blob', headers: { Accept: 'application/pdf' } });
      downloadBlob(res, kind === 'bundle' ? `evidence-${record.recordNumber || record.id}.zip` : `${record.recordNumber || record.id}.pdf`);
      onDone?.(`Downloaded ${kind === 'bundle' ? 'evidence bundle' : 'record PDF'} for ${record.recordNumber || 'record'}.`);
      onClose();
    } catch (e) {
      const msg = await blobError(e, 'Could not build the report.');
      setErr(msg); onError?.(msg);
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {kind === 'bundle' ? 'Inspector evidence bundle' : 'Single record report'}
        <Typography variant="body2" color="text.secondary">
          {kind === 'bundle'
            ? 'A ZIP with the record, its full audit trail and attachments, ready to hand to an inspector.'
            : 'A printable PDF of one record with its sign-offs.'}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>Module</InputLabel>
            <Select label="Module" value={mod} onChange={(e) => { setMod(e.target.value); setRecord(null); }}>
              {QMS_MODULES.map((x) => <MenuItem key={x.code} value={x.code}>{x.label}</MenuItem>)}
            </Select>
          </FormControl>
          <Autocomplete size="small" sx={{ flex: 1, minWidth: 260 }} options={options} loading={loading} value={record}
            onChange={(_e, v) => setRecord(v)} onInputChange={(_e, v) => setQuery(v)} filterOptions={(x) => x}
            getOptionLabel={(o) => (o ? `${o.recordNumber || `#${o.id}`} — ${o.title || ''}` : '')}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText={loading ? 'Searching…' : query ? 'No matching records' : 'No records you have access to'}
            renderInput={(params) => <TextField {...params} label="Record" placeholder="Search by number or title…" />} />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={run} disabled={!record || busy}
                startIcon={busy ? <CircularProgress size={16} color="inherit" /> : (kind === 'bundle' ? <BundleIcon /> : <PdfIcon />)}>
          {busy ? 'Preparing…' : 'Download'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* ── Library ─────────────────────────────────────────────────────────── */

const NO_EXPORT = 'You need the Export permission of this module.';
const permType  = (m) => (m.code === 'MARKET_COMPLAINT' ? 'COMPLAINT' : m.code);

const ReportLibrary = ({ canExportAudit, canExportReports, onToast, onOpenReview, onOpenTrail }) => {
  const { canQms, isSuperAdmin, hasProduct } = useAuth();
  const quality = hasProduct('QMS'), training = hasProduct('LMS');
  const mayExport = (m) => isSuperAdmin || canQms(permType(m), 'EXPORT');
  const mayPrint  = (m) => isSuperAdmin || canQms(permType(m), 'PRINT_REPORT');
  const navigate = useNavigate();
  // Report types this person may build (the backend lists only those).
  const [allowed, setAllowed] = useState(null);
  useEffect(() => {
    getCustomReportFieldsApi()
      .then(({ data }) => setAllowed(new Set(((data?.data || data)?.sources || []).map((x) => x.key))))
      .catch(() => setAllowed(new Set()));
  }, []);
  const more = MORE_REPORTS
    .map((g) => ({ ...g, items: g.items.filter(([src]) => allowed?.has(src)) }))
    .filter((g) => g.items.length);
  const [period, setPeriod] = useState('90');
  const [busy, setBusy] = useState({});
  const [picker, setPicker] = useState({ open: false, module: 'CAPA', kind: 'pdf' });

  const run = async (key, fn, fallbackName, okMsg) => {
    setBusy((b) => ({ ...b, [key]: true }));
    try {
      const res = await fn();
      downloadBlob(res, fallbackName);
      onToast(okMsg || 'Report downloaded.');
    } catch (e) {
      onToast(await blobError(e, 'Could not build the report.'), 'error');
    } finally {
      setBusy((b) => ({ ...b, [key]: false }));
    }
  };
  const range = periodRange(period);
  const periodLabel = PERIODS.find((p) => p.value === period)?.label.toLowerCase();

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5, flexWrap: 'wrap' }}>
        <Typography variant="overline" sx={{ fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary', flex: 1 }}>
          {quality && 'Quality events'}
        </Typography>
        <Typography variant="body2" color="text.secondary">{quality ? 'Log reports cover' : 'The audit trail export covers'}</Typography>
        <Select size="small" value={period} onChange={(e) => setPeriod(e.target.value)} sx={{ minWidth: 150, bgcolor: 'background.paper' }}
                inputProps={{ 'aria-label': 'Report period' }}>
          {PERIODS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </Select>
      </Box>

      {quality && <Box sx={{ display: 'grid', gap: 2, mb: 3,
                 gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(3, minmax(0,1fr))', xl: 'repeat(5, minmax(0,1fr))' } }}>
        {QMS_MODULES.map((m) => (
          <Panel key={m.code} title={m.label} subtitle={m.blurb} bodySx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <ReportButton icon={<SheetIcon />} label="Log" format="XLSX" busy={busy[`${m.code}-log`]}
                          disabled={!mayExport(m)}
                          hint={mayExport(m) ? `One line per ${m.label} record raised in ${periodLabel}` : NO_EXPORT}
                          onClick={() => run(`${m.code}-log`, () => exportQmsLogReportApi(m.code, { format: 'xlsx', ...range }),
                                             `${m.code.toLowerCase()}-log.xlsx`, `${m.label} log downloaded.`)} />
            <ReportButton icon={<PdfIcon />} label="Summary" format="PDF" busy={busy[`${m.code}-sum`]} disabled={!mayExport(m)}
                          hint={mayExport(m) ? 'Counts by status, category and priority, plus the oldest open records' : NO_EXPORT}
                          onClick={() => run(`${m.code}-sum`, () => exportQmsSummaryReportApi(m.code, { format: 'pdf' }),
                                             `${m.code.toLowerCase()}-summary.pdf`, `${m.label} summary downloaded.`)} />
            <ReportButton icon={<RecordIcon />} label="One record" format="PDF" disabled={!mayPrint(m)}
                          hint={mayPrint(m) ? 'Printable form for a single record' : 'You need the Print Report permission of this module.'}
                          onClick={() => setPicker({ open: true, module: m.code, kind: 'pdf' })} />
          </Panel>
        ))}
      </Box>}

      {more.length > 0 && (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1, flexWrap: 'wrap' }}>
            <Typography variant="overline" sx={{ fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary', flex: 1 }}>
              {[quality && 'Quality logs', 'People', hasProduct('DMS') && 'documents', training && 'training'].filter(Boolean).join(', ')} and audit
            </Typography>
            <Button size="small" endIcon={<GoIcon />} onClick={() => navigate(ROUTES.REPORTS_CUSTOM)}>Build your own</Button>
          </Box>
          <Box sx={{ display: 'grid', gap: 2, mb: 3,
                     gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', xl: 'repeat(4, minmax(0,1fr))' } }}>
            {more.map((g) => (
              <Panel key={g.title} title={g.title} subtitle={g.subtitle} bodySx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {g.items.map(([, key, label]) => (
                  <ReportButton key={key} icon={<SheetIcon />} label={label} format="XLSX"
                                hint="Opens in the report builder: adjust it if you like, then download as Excel"
                                onClick={() => navigate(`${ROUTES.REPORTS_CUSTOM}?start=${key}`)} />
                ))}
              </Panel>
            ))}
          </Box>
        </>
      )}

      <Typography variant="overline" sx={{ fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary' }}>
        {quality ? 'Inspection and management review' : 'For inspections'}
      </Typography>
      <Box sx={{ display: 'grid', gap: 2, mt: 1,
                 gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'repeat(2, minmax(0,1fr))', xl: 'repeat(4, minmax(0,1fr))' } }}>
        {quality && <Panel title="Management review pack" subtitle="KPI pack for the periodic QMS management review (ICH Q10)">
          <Button endIcon={<GoIcon />} startIcon={<ReviewIcon />} onClick={onOpenReview}>Open review packs</Button>
        </Panel>}
        {quality && <Panel title="Inspector evidence bundle" subtitle="One record with its audit trail and attachments, as a ZIP">
          <ReportButton icon={<BundleIcon />} label="Build bundle" format="ZIP" disabled={!canExportAudit}
                        hint={canExportAudit ? '' : 'Needs the audit export permission'}
                        onClick={() => setPicker({ open: true, module: 'CAPA', kind: 'bundle' })} />
        </Panel>}
        {training && <Panel title="Training compliance" subtitle="Every training assignment with its current compliance status">
          <ReportButton icon={<TrainingIcon />} label="All departments" format="CSV" busy={busy.lms}
                        disabled={!canExportReports} hint={canExportReports ? '' : 'Needs the report export permission'}
                        onClick={() => run('lms', () => exportLmsComplianceCsvApi({}), 'training-compliance.csv', 'Training compliance downloaded.')} />
        </Panel>}
        <Panel title="Audit trail" subtitle={`Who did what in the system, ${periodLabel}`}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <ReportButton icon={<TrailIcon />} label="Export trail" format="CSV" busy={busy.trail} disabled={!canExportAudit}
                          hint={canExportAudit ? '' : 'Needs the audit export permission'}
                          onClick={() => run('trail', () => exportAuditCsvApi({ from: `${range.from}T00:00:00`, to: `${range.to}T23:59:59` }),
                                             'audit-trail.csv', 'Audit trail downloaded.')} />
            {onOpenTrail && <Button size="small" endIcon={<GoIcon />} onClick={onOpenTrail} sx={{ alignSelf: 'flex-start' }}>Browse the trail</Button>}
          </Box>
        </Panel>
      </Box>

      <RecordReportDialog open={picker.open} module={picker.module} kind={picker.kind}
                          onClose={() => setPicker((p) => ({ ...p, open: false }))}
                          onDone={(msg) => onToast(msg)} />
      {quality && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2.5 }}>
        Log and summary reports include every record in the module, not only your own.
      </Typography>}
    </>
  );
};

export default ReportLibrary;
