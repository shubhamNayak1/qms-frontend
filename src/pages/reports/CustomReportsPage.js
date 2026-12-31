import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, Chip, Alert, Snackbar, TextField, MenuItem, IconButton, Tooltip, Typography,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer, TablePagination, FormControlLabel, Checkbox,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Autocomplete, CircularProgress,
  Menu, ListItemIcon, ListSubheader, Divider, InputAdornment,
} from '@mui/material';
import {
  Add as AddIcon, Block as DisableIcon, CheckCircleOutline as EnableIcon, Save as SaveIcon, FileDownloadOutlined as DownloadIcon,
  ArrowBack as BackIcon, Close as CloseIcon, TableChartOutlined as ReportIcon, Check as CheckIcon,
  Search as SearchIcon, MoreVert as MoreVertIcon, ContentCopy as CopyIcon,
  VerifiedUserOutlined as QualityIcon, PeopleAltOutlined as PeopleIcon, DescriptionOutlined as DocIcon,
  SchoolOutlined as TrainingIcon, ManageSearch as SystemIcon,
} from '@mui/icons-material';
import PageHeader from '../../components/PageHeader';
import { Segmented, EmptyState, UI, SkeletonTableRows, PageSkeleton } from '../../components/ui';
import { statusText } from '../../components/StatusChip';
import { ROUTES } from '../../utils/constants';
import { useAuth } from '../../store/AuthContext';
import {
  getCustomReportFieldsApi, listCustomReportsApi, createCustomReportApi, updateCustomReportApi,
  disableCustomReportApi, enableCustomReportApi, previewCustomReportApi, downloadCustomReportApi,
} from '../../api/customReportApi';

/*
 * "Build a report" — a plain-language report builder over everything the
 * QMS holds: quality records, users and their roles / permissions,
 * documents and who downloaded them, training, and the audit trail.
 *
 * Step 0 picks what the report is about; then the person answers which
 * records, which columns and what order, with a live preview. Underneath
 * it is the saved spec { source, columns, filters, sort, limit } that the
 * backend compiles against a per-type allow-list and the caller's access.
 * The backend only lists report types the person may use.
 */

// ── Dates ─────────────────────────────────────────────────────────────
const iso = (d) => d.toISOString().slice(0, 10);
const todayIso = () => iso(new Date());
const daysAgo = (n) => iso(new Date(Date.now() - n * 864e5));
const daysAhead = (n) => iso(new Date(Date.now() + n * 864e5));
const yearStart = () => `${new Date().getFullYear()}-01-01`;
const monthStart = () => { const d = new Date(); return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1))); };

// ── Per-type layout: quick filters and ready-made starting points ─────
// Quick filter kinds: chips (pick values; empty = any), dates (between),
// state (QMS open/closed switch). Values for chips come from the backend.
const AREAS = [
  { key: 'People', label: 'People & access', icon: <PeopleIcon /> },
  { key: 'Documents', label: 'Documents', icon: <DocIcon /> },
  { key: 'Training', label: 'Training', icon: <TrainingIcon /> },
  { key: 'Quality', label: 'Quality records', icon: <QualityIcon /> },
  { key: 'System', label: 'Audit trail', icon: <SystemIcon /> },
];

const f = (field, op, value) => ({ field, op, value, value2: '' });
const SOURCE_UI = {
  QMS_CHANGE_LOG: {
    quick: [{ type: 'chips', field: 'status', label: 'Status' }, { type: 'chips', field: 'department', label: 'Department' }, { type: 'chips', field: 'overdue', label: 'Overdue' }, { type: 'dates', field: 'created_at', label: 'Raised between' }],
    templates: [{ key: 'log-change', title: 'Change control log', text: 'Category, what the change relates to, approval, target date and extension.' }],
  },
  QMS_CAPA_LOG: {
    quick: [{ type: 'chips', field: 'status', label: 'Status' }, { type: 'chips', field: 'department', label: 'Department' }, { type: 'chips', field: 'overdue', label: 'Overdue' }, { type: 'dates', field: 'created_at', label: 'Raised between' }],
    templates: [{ key: 'log-capa', title: 'CAPA log', text: 'Source, approval, target date and extension.' }],
  },
  QMS_DEVIATION_LOG: {
    quick: [{ type: 'chips', field: 'status', label: 'Status' }, { type: 'chips', field: 'department', label: 'Department' }, { type: 'chips', field: 'overdue', label: 'Overdue' }, { type: 'dates', field: 'created_at', label: 'Raised between' }],
    templates: [{ key: 'log-deviation', title: 'Deviation log', text: 'Classification, target date and extension.' }],
  },
  QMS_ACTIONS: {
    quick: [{ type: 'chips', field: 'status', label: 'Status' }, { type: 'chips', field: 'department', label: 'Department' }, { type: 'chips', field: 'overdue', label: 'Overdue' }, { type: 'dates', field: 'created_at', label: 'Assigned between' }],
    templates: [{ key: 'log-actions', title: 'Action plan log', text: 'Every action plan with its dates and what was done.' }, { key: 'log-actions-late', title: 'Overdue action plans', text: 'Open action plans past their target date.', quick: { overdue: ['Yes'] } }],
  },
  QMS_EXTENSIONS: {
    quick: [{ type: 'chips', field: 'record_type', label: 'Record type' }, { type: 'chips', field: 'status', label: 'Status' }, { type: 'dates', field: 'asked_at', label: 'Asked between' }],
    templates: [{ key: 'log-extensions', title: 'Extension log', text: 'Every extension of a record or an action plan, with days and justification.' }],
  },
  QMS: {
    quick: [
      { type: 'chips', field: 'record_type', label: 'Record type' },
      { type: 'state', field: 'closed_date', label: 'Open or closed' },
      { type: 'chips', field: 'priority', label: 'Priority' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'dates', field: 'created_at', label: 'Raised between' },
    ],
    templates: [
      { key: 'qms-open', title: 'All open records', text: 'Everything not yet closed, newest first.', quick: { closed_date: 'open' } },
      { key: 'qms-old', title: 'Open for over 30 days', text: 'Open records getting old, oldest first.',
        quick: { closed_date: 'open' }, extra: [f('days_open', 'GT', '30')], addColumns: ['days_open'], sort: ['days_open', 'DESC'] },
      { key: 'qms-closed', title: 'Closed this year', text: 'Records closed since 1 January.',
        quick: { closed_date: 'closed' }, extra: [f('closed_date', 'GTE', yearStart())], addColumns: ['closed_date'], sort: ['closed_date', 'DESC'] },
    ],
  },
  USERS: {
    quick: [
      { type: 'chips', field: 'account_status', label: 'Account status' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'lock_status', label: 'Locked' },
      { type: 'dates', field: 'created_at', label: 'Created between' },
      { type: 'dates', field: 'last_login_at', label: 'Last signed in between' },
      { type: 'dates', field: 'password_changed_at', label: 'Password changed between' },
    ],
    templates: [
      { key: 'users-all', title: 'All users', text: 'Every account with its status, roles and last sign-in.' },
      { key: 'users-active', title: 'Active users', text: 'Accounts that can sign in.', quick: { account_status: ['Active'] } },
      { key: 'users-disabled', title: 'Disabled users', text: 'Accounts that have been switched off.', quick: { account_status: ['Disabled'] } },
      { key: 'users-new', title: 'New users this month', text: 'Accounts created since the 1st.',
        quick: { created_at: [monthStart(), ''] }, addColumns: ['created_by'] },
      { key: 'users-pw-changed', title: 'Passwords changed (last 30 days)', text: 'Who changed their password recently.',
        quick: { password_changed_at: [daysAgo(30), todayIso()] }, sort: ['password_changed_at', 'DESC'] },
      { key: 'users-pw-old', title: 'Passwords older than 90 days', text: 'Accounts due a password change.',
        extra: [f('password_age_days', 'GT', '90')], addColumns: ['password_age_days'], sort: ['password_age_days', 'DESC'] },
      { key: 'users-never', title: 'Never signed in', text: 'Accounts that have not been used yet.', extra: [f('last_login_at', 'IS_NULL', '')] },
      { key: 'users-locked', title: 'Locked accounts', text: 'Locked after too many failed sign-ins.',
        quick: { lock_status: ['Locked'] }, addColumns: ['failed_login_attempts'] },
    ],
  },
  USER_ROLES: {
    quick: [
      { type: 'chips', field: 'role', label: 'Role' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'account_status', label: 'Account status' },
    ],
    templates: [{ key: 'roles-who', title: 'Who holds which role', text: 'One row per person and role.' }],
  },
  PERMISSIONS: {
    quick: [
      { type: 'chips', field: 'area', label: 'Area' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'permission', label: 'Permission' },
      { type: 'chips', field: 'account_status', label: 'Account status' },
    ],
    templates: [
      { key: 'perm-who', title: 'Who has which permission', text: 'Every permission of every user, and where it comes from.' },
      { key: 'perm-admin', title: 'Admin and user-management rights', text: 'Who can manage users, roles and settings.',
        quick: { area: ['ADMIN', 'USER'] } },
      { key: 'perm-direct', title: 'Directly granted permissions', text: 'Permissions given to a person outside their roles.',
        extra: [f('granted_through', 'LIKE', 'Direct')], addColumns: ['granted_by', 'granted_on'] },
    ],
  },
  ROLE_PERMISSIONS: {
    quick: [
      { type: 'chips', field: 'role', label: 'Role' },
      { type: 'chips', field: 'area', label: 'Area' },
    ],
    templates: [{ key: 'roles-def', title: 'What each role allows', text: 'Every permission of every role.' }],
  },
  DOCUMENTS: {
    quick: [
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'chips', field: 'category', label: 'Category' },
      { type: 'chips', field: 'access_level', label: 'Access level' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'dates', field: 'review_date', label: 'Review due between' },
      { type: 'dates', field: 'effective_date', label: 'Effective between' },
    ],
    templates: [
      { key: 'docs-effective', title: 'Effective documents', text: 'Everything currently in force.', quick: { status: ['EFFECTIVE'] } },
      { key: 'docs-review', title: 'Reviews due in 30 days', text: 'Documents coming up for periodic review.',
        quick: { status: ['EFFECTIVE'], review_date: [todayIso(), daysAhead(30)] }, sort: ['review_date', 'ASC'] },
      { key: 'docs-wip', title: 'Drafts and documents in review', text: 'Work in progress, not yet effective.',
        quick: { status: ['DRAFT', 'UNDER_REVIEW', 'APPROVED'] } },
      { key: 'docs-expiring', title: 'Expiring in 60 days', text: 'Documents whose validity ends soon.',
        extra: [{ field: 'expiry_date', op: 'BETWEEN', value: todayIso(), value2: daysAhead(60) }],
        addColumns: ['expiry_date'], sort: ['expiry_date', 'ASC'] },
      { key: 'docs-external', title: 'External documents', text: 'Standards, guidelines and manuals made by others, with edition and next check.',
        quick: { status: ['EFFECTIVE'] }, extra: [{ field: 'origin', op: 'EQ', value: 'External' }], addColumns: ['publisher', 'edition', 'source_link'] },
      { key: 'docs-emergency', title: 'Emergency releases', text: 'Documents that were effective before they were approved.',
        extra: [{ field: 'emergency_release', op: 'LIKE', value: 'Yes' }], addColumns: ['emergency_release', 'emergency_reason', 'emergency_check_by'] },
    ],
  },
  DOCUMENT_READINGS: {
    quick: [
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'dates', field: 'due_on', label: 'Due between' },
    ],
    templates: [
      { key: 'rd-late', title: 'Overdue reading', text: 'People who have not confirmed a document in time.', quick: { status: ['Overdue'] }, addColumns: ['days_late'], sort: ['due_on', 'ASC'] },
      { key: 'rd-all', title: 'Reading progress', text: 'Everyone who was asked to read a version, and when they confirmed it.' },
    ],
  },
  DOCUMENT_CHANGES: {
    quick: [
      { type: 'chips', field: 'kind', label: 'Kind' },
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'dates', field: 'requested_at', label: 'Asked between' },
    ],
    templates: [
      { key: 'ch-open', title: 'Running change requests', text: 'Waiting for a decision or in work, with their open actions.',
        quick: { status: ['Waiting for decision', 'In work'] } },
      { key: 'ch-all', title: 'Change request register', text: 'Every request to create, change or retire a document.' },
    ],
  },
  DOCUMENT_APPROVALS: {
    quick: [
      { type: 'chips', field: 'step', label: 'Step' },
      { type: 'chips', field: 'decision', label: 'Decision' },
      { type: 'chips', field: 'category', label: 'Type' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'dates', field: 'asked_at', label: 'Asked between' },
    ],
    templates: [
      { key: 'ap-time', title: 'Reviews and approvals with their time', text: 'Who decided what, and how many days after submission.' },
      { key: 'ap-late', title: 'Late reviews and approvals', text: 'Decisions that are past their deadline.',
        extra: [{ field: 'overdue', op: 'EQ', value: 'Yes' }] },
    ],
  },
  DOCUMENT_COPIES: {
    quick: [
      { type: 'chips', field: 'status', label: 'Copy status' },
      { type: 'chips', field: 'copy_type', label: 'Copy type' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'overdue', label: 'Overdue' },
      { type: 'dates', field: 'issued_at', label: 'Issued between' },
    ],
    templates: [
      { key: 'cp-register', title: 'Copy register', text: 'Every numbered copy.' },
      { key: 'cp-open', title: 'Outstanding copies', text: 'Copies in use or not yet returned.',
        extra: [{ field: 'outstanding', op: 'EQ', value: 'Yes' }] },
      { key: 'cp-overdue', title: 'Overdue copies', text: 'Recalled copies past their return date.',
        quick: { overdue: ['Yes'] }, addColumns: ['return_by', 'recall_reason'], sort: ['return_by', 'ASC'] },
      { key: 'cp-recall', title: 'Recalled copies and their outcome', text: 'What came back, what was destroyed and what is still out.',
        extra: [{ field: 'recalled_at', op: 'IS_NOT_NULL' }], addColumns: ['recalled_at', 'recall_reason', 'return_by', 'closed_at', 'closing_note'] },
      { key: 'cp-replaced', title: 'Replacement copies', text: 'New copies with what happened to the old one.',
        extra: [{ field: 'replaces', op: 'IS_NOT_NULL' }], addColumns: ['replaces', 'replaced_copy_was', 'reason'] },
    ],
  },
  DOCUMENT_DOWNLOADS: {
    quick: [
      { type: 'chips', field: 'acknowledged', label: 'Acknowledged' },
      { type: 'chips', field: 'copy_type', label: 'Copy type' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'dates', field: 'downloaded_at', label: 'Downloaded between' },
    ],
    templates: [
      { key: 'dl-recent', title: 'Downloads in the last 30 days', text: 'Who took which document.',
        quick: { downloaded_at: [daysAgo(30), todayIso()] } },
      { key: 'dl-unack', title: 'Not yet acknowledged', text: 'Controlled copies nobody has confirmed reading.',
        quick: { acknowledged: ['No'] } },
    ],
  },
  TRAINING: {
    quick: [
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'chips', field: 'timeliness', label: 'Overdue?' },
      { type: 'chips', field: 'mandatory', label: 'Mandatory' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'program', label: 'Programme' },
      { type: 'dates', field: 'due_date', label: 'Due between' },
      { type: 'dates', field: 'completed_at', label: 'Completed between' },
    ],
    templates: [
      { key: 'tr-overdue', title: 'Overdue training', text: 'Assignments past their due date.', quick: { timeliness: ['Overdue'] } },
      { key: 'tr-done', title: 'Completed this year', text: 'Who finished which training.',
        quick: { status: ['COMPLETED'], completed_at: [yearStart(), todayIso()] }, addColumns: ['last_score'], sort: ['completed_at', 'DESC'] },
      { key: 'tr-mandatory', title: 'Mandatory training status', text: 'Every mandatory assignment and where it stands.',
        quick: { mandatory: ['Mandatory'] } },
      { key: 'tr-person', title: 'Training record per person', text: 'Everything each person was assigned, by name.',
        sort: ['person', 'ASC'], addColumns: ['last_score', 'assigned_by_name'] },
    ],
  },
  CERTIFICATES: {
    quick: [
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'chips', field: 'department', label: 'Department' },
      { type: 'chips', field: 'program', label: 'Programme' },
      { type: 'dates', field: 'expiry_date', label: 'Expires between' },
    ],
    templates: [
      { key: 'cert-all', title: 'All certificates', text: 'Every certificate issued.' },
      { key: 'cert-expiring', title: 'Expiring in 60 days', text: 'Certificates that need renewing soon.',
        quick: { expiry_date: [todayIso(), daysAhead(60)] }, sort: ['expiry_date', 'ASC'] },
    ],
  },
  PROGRAMS: {
    quick: [
      { type: 'chips', field: 'status', label: 'Status' },
      { type: 'chips', field: 'mandatory', label: 'Mandatory' },
      { type: 'chips', field: 'category', label: 'Category' },
      { type: 'chips', field: 'department', label: 'Department' },
    ],
    templates: [{ key: 'prog-compliance', title: 'Compliance by programme', text: 'Assigned, completed and % per programme.',
                  sort: ['compliance_pct', 'ASC'] }],
  },
  AUDIT_TRAIL: {
    quick: [
      { type: 'chips', field: 'action', label: 'Action' },
      { type: 'chips', field: 'module', label: 'Area' },
      { type: 'chips', field: 'outcome', label: 'Outcome' },
      { type: 'dates', field: 'event_timestamp', label: 'Happened between' },
    ],
    templates: [
      { key: 'audit-week', title: 'Everything in the last 7 days', text: 'The full trail for the past week.',
        quick: { event_timestamp: [daysAgo(7), todayIso()] } },
      { key: 'audit-failed-login', title: 'Failed sign-ins', text: 'Sign-in attempts that did not succeed.',
        quick: { action: ['LOGIN'], outcome: ['FAILURE'] }, addColumns: ['ip_address'] },
      { key: 'audit-changes', title: 'Changes and deletions', text: 'Records created, changed or deleted.',
        quick: { action: ['CREATE', 'UPDATE', 'DELETE'] } },
      { key: 'audit-approvals', title: 'Approvals and rejections', text: 'Every decision taken in a workflow.',
        quick: { action: ['APPROVE', 'REJECT', 'PUBLISH', 'CLOSE'] } },
    ],
  },
};

const NO_UI = { quick: [], templates: [] };

// "More conditions": operator choices in words, per kind of column.
const CONDITIONS = {
  TEXT: [['LIKE', 'contains'], ['EQ', 'is exactly'], ['NEQ', 'is not'], ['IS_NULL', 'is empty'], ['IS_NOT_NULL', 'is not empty']],
  NUMBER: [['GT', 'is more than'], ['LT', 'is less than'], ['EQ', 'is exactly'], ['BETWEEN', 'is between']],
  DATE: [['GTE', 'is on or after'], ['LTE', 'is on or before'], ['BETWEEN', 'is between'], ['IS_NULL', 'is empty'], ['IS_NOT_NULL', 'is not empty']],
};
const ROW_LIMITS = [[100, '100 rows'], [1000, '1,000 rows'], [5000, '5,000 rows'], [100000, 'All rows (up to 100,000)']];
const isIdColumn = (c) => / ID$/.test(c.label);

// Make stored values readable: PENDING_HOD → "Pending HOD", WORK_INSTRUCTION → "Work instruction".
const ACRONYMS = new Set(['HOD', 'QA', 'RA', 'CAPA', 'SOP', 'ID', 'DMS', 'LMS', 'QMS', 'IP', 'URL']);
const humanize = (v) => {
  const s = String(v);
  if (!/^[A-Z0-9_]+$/.test(s) || !/[A-Z]/.test(s)) return s;
  return s.split('_').map((w, i) => (ACRONYMS.has(w) ? w : i === 0 ? w.charAt(0) + w.slice(1).toLowerCase() : w.toLowerCase())).join(' ');
};
const valueLabel = (field, v) => (field === 'status' ? statusText(v) : humanize(v));

// ── Friendly form ⇄ saved spec ────────────────────────────────────────
const blankForm = (src) => ({
  source: src.key, quick: {}, extra: [],
  columns: (src.defaultColumns || []).slice(),
  sortField: src.defaultSort, sortDir: src.columns.find((c) => c.key === src.defaultSort)?.type === 'DATE' ? 'DESC' : 'ASC',
  limit: 1000,
});

const formFromTemplate = (src, t) => {
  const form = blankForm(src);
  if (!t) return form;
  form.quick = { ...(t.quick || {}) };
  form.extra = (t.extra || []).map((x) => ({ value2: '', ...x }));
  const add = (t.addColumns || []).filter((c) => src.columns.some((k) => k.key === c) && !form.columns.includes(c));
  form.columns = [...form.columns, ...add];
  if (t.sort) [form.sortField, form.sortDir] = t.sort;
  return form;
};

const toSpec = (form, ui) => {
  const filters = [];
  (ui?.quick || []).forEach((q) => {
    const v = form.quick[q.field];
    if (q.type === 'chips' && Array.isArray(v) && v.length) filters.push({ field: q.field, op: 'IN', values: v });
    if (q.type === 'state' && v === 'open') filters.push({ field: q.field, op: 'IS_NULL' });
    if (q.type === 'state' && v === 'closed') filters.push({ field: q.field, op: 'IS_NOT_NULL' });
    if (q.type === 'dates' && Array.isArray(v)) {
      const [from, to] = v;
      if (from && to) filters.push({ field: q.field, op: 'BETWEEN', values: [from, to] });
      else if (from) filters.push({ field: q.field, op: 'GTE', value: from });
      else if (to) filters.push({ field: q.field, op: 'LTE', value: to });
    }
  });
  form.extra.forEach((x) => {
    if (!x.field || !x.op) return;
    if (x.op === 'IS_NULL' || x.op === 'IS_NOT_NULL') filters.push({ field: x.field, op: x.op });
    else if (x.op === 'BETWEEN') { if (x.value && x.value2) filters.push({ field: x.field, op: 'BETWEEN', values: [x.value, x.value2] }); }
    else if (x.value !== '' && x.value != null) filters.push({ field: x.field, op: x.op, value: x.value });
  });
  return { source: form.source, columns: form.columns, filters, sort: [{ field: form.sortField, dir: form.sortDir }], limit: form.limit };
};

/** Read a saved spec back into the friendly form; anything else goes to "More conditions". */
const fromSpec = (spec, src, ui) => {
  const form = blankForm(src);
  if ((spec.columns || []).length) form.columns = spec.columns.slice();
  if (spec.sort?.[0]) { form.sortField = spec.sort[0].field; form.sortDir = spec.sort[0].dir || 'ASC'; }
  if (spec.limit) form.limit = spec.limit;
  const used = new Set();
  (spec.filters || []).forEach((x, i) => {
    const q = (ui?.quick || []).find((qq) => qq.field === x.field && !used.has(qq.field));
    const vals = Array.isArray(x.values) ? x.values.map(String) : [];
    if (q?.type === 'chips' && x.op === 'IN') { form.quick[q.field] = vals; used.add(q.field); return; }
    if (q?.type === 'state' && (x.op === 'IS_NULL' || x.op === 'IS_NOT_NULL')) {
      form.quick[q.field] = x.op === 'IS_NULL' ? 'open' : 'closed'; used.add(q.field); return;
    }
    if (q?.type === 'dates' && ['BETWEEN', 'GTE', 'LTE'].includes(x.op)) {
      form.quick[q.field] = x.op === 'BETWEEN' ? [vals[0] || '', vals[1] || ''] : x.op === 'GTE' ? [String(x.value), ''] : ['', String(x.value)];
      used.add(q.field); return;
    }
    form.extra.push({ field: x.field, op: x.op, value: x.op === 'BETWEEN' ? vals[0] || '' : (x.value ?? vals.join(', ')),
                      value2: x.op === 'BETWEEN' ? vals[1] || '' : '', key: i });
  });
  return form;
};

// ── Small building blocks ─────────────────────────────────────────────
/** Multi-select: chips for a few choices, a searchable box for many. Empty = any. */
const ValuePicker = ({ field, options: known, value, onChange }) => {
  // Keep chosen values visible even if no row has them yet (e.g. a template's choice).
  const options = [...known, ...value.filter((v) => !known.includes(v))];
  if (options.length > 8) {
    return (
      <Autocomplete multiple size="small" options={options} value={value} getOptionLabel={(o) => valueLabel(field, o)}
                    onChange={(_e, v) => onChange(v)} sx={{ flex: 1 }}
                    renderInput={(p) => <TextField {...p} placeholder={value.length ? '' : 'Any'} />} />
    );
  }
  if (options.length === 0) return <Typography variant="caption" color="text.secondary">No values yet.</Typography>;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <Chip key={o} size="small" label={valueLabel(field, o)} clickable aria-pressed={on}
                icon={on ? <CheckIcon sx={{ fontSize: '15px !important' }} /> : undefined}
                color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
                onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])} sx={{ fontWeight: 600 }} />
        );
      })}
    </Box>
  );
};

const DateRange = ({ value = ['', ''], onChange }) => {
  const [from, to] = value;
  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <TextField type="date" size="small" label="From" InputLabelProps={{ shrink: true }} value={from || ''}
                 onChange={(e) => onChange([e.target.value, to || ''])} sx={{ width: 160 }} />
      <TextField type="date" size="small" label="To" InputLabelProps={{ shrink: true }} value={to || ''}
                 onChange={(e) => onChange([from || '', e.target.value])} sx={{ width: 160 }} />
      <TextField select size="small" value="" sx={{ width: 150 }} SelectProps={{ displayEmpty: true }}
                 inputProps={{ 'aria-label': 'Quick date range' }}
                 onChange={(e) => {
                   const k = e.target.value;
                   if (k === 'any') onChange(['', '']);
                   if (k === '7') onChange([daysAgo(7), todayIso()]);
                   if (k === '30') onChange([daysAgo(30), todayIso()]);
                   if (k === '90') onChange([daysAgo(90), todayIso()]);
                   if (k === 'year') onChange([yearStart(), todayIso()]);
                   if (k === 'next30') onChange([todayIso(), daysAhead(30)]);
                 }}>
        <MenuItem value="" disabled>Quick pick…</MenuItem>
        <MenuItem value="7">Last 7 days</MenuItem>
        <MenuItem value="30">Last 30 days</MenuItem>
        <MenuItem value="90">Last 90 days</MenuItem>
        <MenuItem value="year">This year</MenuItem>
        <MenuItem value="next30">Next 30 days</MenuItem>
        <MenuItem value="any">Any date</MenuItem>
      </TextField>
    </Box>
  );
};

/** One labelled line of the form: label on the left, control on the right. */
const Row = ({ label, hint, children, onRemove, top }) => (
  <Box sx={{ display: 'grid', gap: { xs: 0.75, md: 2 }, py: 1.25,
             gridTemplateColumns: { xs: '1fr', md: '190px minmax(0, 1fr) 32px' }, alignItems: top ? 'start' : 'center' }}>
    <Box sx={{ pt: top ? 0.75 : 0 }}>
      <Typography variant="body2" fontWeight={600}>{label}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Box>
    <Box sx={{ minWidth: 0, display: 'flex', alignItems: 'center' }}>{children}</Box>
    <Box>
      {onRemove && (
        <Tooltip title="Remove this filter">
          <IconButton size="small" onClick={onRemove} aria-label={`Remove ${label} filter`}><CloseIcon fontSize="small" /></IconButton>
        </Tooltip>
      )}
    </Box>
  </Box>
);

const SectionTitle = ({ children }) => (
  <Typography variant="overline" sx={{ display: 'block', mt: 2, mb: 0.25, fontWeight: 700, letterSpacing: '.08em', color: 'text.secondary' }}>
    {children}
  </Typography>
);

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fmtDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ══════════════════════════════════════════════════════════════════════
// List of every report, newest first, with filters.
const CustomReportsPage = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [sources, setSources] = useState(null);     // only the types this person may use
  const [reports, setReports] = useState([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [editing, setEditing] = useState(null);     // { id, name, description, shared, canEdit, form }
  const [snack, setSnack] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [menu, setMenu] = useState(null);           // { anchor, report }
  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [byFilter, setByFilter] = useState('anyone');
  const [visFilter, setVisFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(10);

  useEffect(() => {
    getCustomReportFieldsApi()
      .then(({ data }) => {
        const d = data?.data || data || {};
        setSources(d.sources || []);
      })
      .catch(() => setSources([]));
  }, []);

  const refreshList = useCallback(() => listCustomReportsApi()
    .then(({ data }) => setReports(data?.data || data || []))
    .catch(() => {})
    .finally(() => setListLoaded(true)), []);
  useEffect(() => { refreshList(); }, [refreshList]);

  const srcByKey = useMemo(() => Object.fromEntries((sources || []).map((s) => [s.key, s])), [sources]);

  const startNew = (src, template) => setEditing({
    id: null, name: template ? template.title : '', description: '', shared: false, canEdit: true,
    form: src ? formFromTemplate(src, template) : null,
  });

  // Deep link: /reports/custom?start=<template key> opens the form pre-filled.
  useEffect(() => {
    const key = params.get('start');
    if (!key || !sources) return;
    for (const s of sources) {
      const t = (SOURCE_UI[s.key]?.templates || []).find((x) => x.key === key);
      if (t) { startNew(s, t); break; }
    }
    params.delete('start'); setParams(params, { replace: true });
  }, [sources]); // eslint-disable-line react-hooks/exhaustive-deps

  const openReport = (r, asCopy = false) => {
    const src = srcByKey[r.definition?.source || 'QMS'];
    if (!src) { setSnack({ severity: 'error', message: 'You don\u2019t have access to this kind of report.' }); return; }
    setEditing({
      id: asCopy ? null : r.id, name: asCopy ? `Copy of ${r.name}` : r.name, description: r.description || '',
      shared: asCopy ? false : !!r.shared, canEdit: asCopy ? true : r.canEdit !== false,
      form: fromSpec(r.definition || {}, src, SOURCE_UI[src.key]),
    });
  };

  const download = (id, name) => downloadCustomReportApi(id, 'XLSX')
    .then((res) => {
      const cd = res.headers?.['content-disposition'] || '';
      const m = /filename="?([^";]+)"?/.exec(cd);
      saveBlob(res.data, m ? m[1] : `${name || 'report'}_${todayIso()}.xlsx`);
    })
    .catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || 'Download failed.' }));

  // Reports are never deleted: they are disabled (kept, cannot be run) and can be enabled again.
  const doDisable = () => {
    const r = toDelete; setToDelete(null);
    disableCustomReportApi(r.id)
      .then(() => { setSnack({ severity: 'success', message: `"${r.name}" disabled. You can enable it again from the ⋮ menu.` }); refreshList(); })
      .catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || 'Disable failed.' }));
  };
  const doEnable = (r) => enableCustomReportApi(r.id)
    .then(() => { setSnack({ severity: 'success', message: `"${r.name}" enabled.` }); refreshList(); })
    .catch((e) => setSnack({ severity: 'error', message: e?.response?.data?.message || 'Enable failed.' }));

  const snackbar = (
    <Snackbar open={!!snack} autoHideDuration={4000} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      {snack ? <Alert severity={snack.severity} onClose={() => setSnack(null)} variant="filled">{snack.message}</Alert> : <div />}
    </Snackbar>
  );

  if (!sources) {
    return (
      <Box>
        <PageHeader title="Reports" breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Reports', href: ROUTES.REPORTS }, { label: 'Build a report' }]} />
        <PageSkeleton text="Loading reports…" kpis={0} header={false} />
      </Box>
    );
  }

  if (editing) {
    return (
      <>
        <ReportForm editing={editing} setEditing={setEditing} sources={sources} srcByKey={srcByKey}
                    onClose={() => { setEditing(null); refreshList(); }}
                    onSaved={(msg) => { setSnack({ severity: 'success', message: msg }); refreshList(); }}
                    onError={(msg) => setSnack({ severity: 'error', message: msg })}
                    download={download} />
        {snackbar}
      </>
    );
  }

  // ── Filters on the list ──────────────────────────────────────────────
  const term = q.trim().toLowerCase();
  const rows = reports.filter((r) => {
    const src = r.definition?.source || 'QMS';
    if (moduleFilter && src !== moduleFilter) return false;
    if (byFilter === 'me' && r.ownerId !== user?.id) return false;
    if (byFilter === 'others' && r.ownerId === user?.id) return false;
    if (visFilter === 'private' && r.shared) return false;
    if (visFilter === 'shared' && !r.shared) return false;
    if (term && !`${r.name} ${r.description || ''} ${r.ownerName || ''}`.toLowerCase().includes(term)) return false;
    return true;
  });
  const filtersOn = !!(term || moduleFilter || byFilter !== 'anyone' || visFilter !== 'all');
  const pageRows = rows.slice(page * rpp, page * rpp + rpp);

  return (
    <Box>
      <PageHeader
        title="Reports"
        subtitle="Every report built in the system, newest first. Download any of them as Excel with today's data, or create a new one."
        breadcrumbs={[{ label: 'Dashboard', href: ROUTES.DASHBOARD }, { label: 'Reports', href: ROUTES.REPORTS }, { label: 'Build a report' }]}
        action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => startNew(null)}>Create report</Button>}
      />

      <Card sx={{ overflow: 'hidden' }}>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${UI.hairline}` }}>
          <TextField size="small" placeholder="Search by name…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }}
                     sx={{ flex: '1 1 220px', maxWidth: 340 }}
                     InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
          <TextField select size="small" label="Module" value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setPage(0); }}
                     sx={{ minWidth: 190 }} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
            <MenuItem value="">All modules</MenuItem>
            {sources.map((s) => <MenuItem key={s.key} value={s.key}>{s.label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Created by" value={byFilter} onChange={(e) => { setByFilter(e.target.value); setPage(0); }}
                     sx={{ minWidth: 150 }}>
            <MenuItem value="anyone">Anyone</MenuItem>
            <MenuItem value="me">Me</MenuItem>
            <MenuItem value="others">Other people</MenuItem>
          </TextField>
          <TextField select size="small" label="Visible to" value={visFilter} onChange={(e) => { setVisFilter(e.target.value); setPage(0); }}
                     sx={{ minWidth: 150 }}>
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="private">Only the creator</MenuItem>
            <MenuItem value="shared">Shared</MenuItem>
          </TextField>
          {filtersOn && (
            <Button size="small" onClick={() => { setQ(''); setModuleFilter(''); setByFilter('anyone'); setVisFilter('all'); setPage(0); }}>
              Clear filters
            </Button>
          )}
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { bgcolor: UI.subtle, fontWeight: 700, color: 'text.secondary', fontSize: 12, whiteSpace: 'nowrap' } }}>
                <TableCell>Report name</TableCell>
                <TableCell>Module</TableCell>
                <TableCell>Created</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!listLoaded && <SkeletonTableRows rows={5} cols={4} />}
              {listLoaded && rows.length === 0 && (
                <TableRow><TableCell colSpan={4} sx={{ border: 0 }}>
                  {filtersOn
                    ? <EmptyState icon={<ReportIcon />} title="No reports match" text="Try another module or clear the filters." />
                    : <EmptyState icon={<ReportIcon />} title="No reports yet"
                                  text="Create the first one. It will appear here for you (and for everyone, if you share it)."
                                  action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => startNew(null)}>Create report</Button>} />}
                </TableCell></TableRow>
              )}
              {pageRows.map((r) => {
                const src = srcByKey[r.definition?.source || 'QMS'];
                return (
                  <TableRow key={r.id} hover sx={r.disabled ? { '& td': { color: 'text.disabled' } } : undefined}>
                    <TableCell sx={{ cursor: r.disabled ? 'default' : 'pointer', minWidth: 200 }} onClick={() => !r.disabled && openReport(r)}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="body2" fontWeight={600} color={r.disabled ? 'text.disabled' : undefined}>{r.name}</Typography>
                        {r.disabled && <Chip size="small" variant="outlined" label="Disabled" sx={{ height: 20, fontSize: 11 }} />}
                        {r.shared && <Chip size="small" variant="outlined" color="primary" label="Shared" sx={{ height: 20, fontSize: 11 }} />}
                      </Box>
                      {r.description && <Typography variant="caption" color="text.secondary">{r.description}</Typography>}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{src?.label || 'No access'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Typography variant="body2">{r.ownerId === user?.id ? 'You' : (r.ownerName || r.createdBy || '—')}</Typography>
                      <Typography variant="caption" color="text.secondary">{r.createdAt ? fmtDate(r.createdAt) : ''}</Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Button size="small" variant="outlined" startIcon={<DownloadIcon />} disabled={!src || r.disabled}
                              onClick={() => download(r.id, r.name)}>Excel</Button>
                      <Button size="small" sx={{ ml: 0.5 }} disabled={!src || r.disabled} onClick={() => openReport(r)}>
                        {r.canEdit === false ? 'View' : 'Edit'}
                      </Button>
                      <IconButton size="small" aria-label={`More actions for ${r.name}`} onClick={(e) => setMenu({ anchor: e.currentTarget, report: r })}>
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        {rows.length > 10 && (
          <TablePagination component="div" count={rows.length} page={page} rowsPerPage={rpp}
                           onPageChange={(_e, p) => setPage(p)} rowsPerPageOptions={[10, 25, 50]}
                           onRowsPerPageChange={(e) => { setRpp(Number(e.target.value)); setPage(0); }} />
        )}
      </Card>

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {!menu?.report?.disabled && (
          <MenuItem onClick={() => { const r = menu.report; setMenu(null); openReport(r, true); }}>
            <ListItemIcon><CopyIcon fontSize="small" /></ListItemIcon>Duplicate
          </MenuItem>
        )}
        {menu?.report?.canEdit !== false && !menu?.report?.disabled && (
          <MenuItem onClick={() => { const r = menu.report; setMenu(null); setToDelete(r); }} sx={{ color: 'error.main' }}>
            <ListItemIcon><DisableIcon fontSize="small" color="error" /></ListItemIcon>Disable
          </MenuItem>
        )}
        {menu?.report?.canEdit !== false && menu?.report?.disabled && (
          <MenuItem onClick={() => { const r = menu.report; setMenu(null); doEnable(r); }} sx={{ color: 'success.main' }}>
            <ListItemIcon><EnableIcon fontSize="small" color="success" /></ListItemIcon>Enable
          </MenuItem>
        )}
      </Menu>

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Disable this report?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            "{toDelete?.name}" can no longer be run or downloaded{toDelete?.shared ? ', and people it is shared with will stop seeing it' : ''}.
            It stays in your list, marked Disabled, and you can enable it again at any time.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setToDelete(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={doDisable}>Disable</Button>
        </DialogActions>
      </Dialog>
      {snackbar}
    </Box>
  );
};

// ══════════════════════════════════════════════════════════════════════
// One form, top to bottom: name, module, start from, filters, columns,
// sort, sharing; preview underneath.
const PRIMARY_FILTERS = 3;

const ReportForm = ({ editing, setEditing, sources, srcByKey, onClose, onSaved, onError, download }) => {
  const form = editing.form;
  const src = form ? srcByKey[form.source] : null;
  const ui = (form && SOURCE_UI[form.source]) || NO_UI;
  const setForm = (changes) => setEditing((e) => ({ ...e, form: { ...e.form, ...changes } }));
  const setQuick = (field, v) => setForm({ quick: { ...form.quick, [field]: v } });
  const setMeta = (changes) => setEditing((e) => ({ ...e, ...changes }));
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [addMenu, setAddMenu] = useState(null);
  const nameRef = useRef(null);
  const readOnly = editing.id && editing.canEdit === false;

  // Which quick filters are on screen: the module's first few, plus any with a value.
  const hasValue = (field) => {
    const v = form?.quick?.[field];
    return Array.isArray(v) ? v.some(Boolean) : !!v && v !== 'all';
  };
  const [shown, setShown] = useState(() => new Set(
    (ui.quick || []).filter((qq, i) => i < PRIMARY_FILTERS || hasValue(qq.field)).map((qq) => qq.field)));

  const colByKey = useMemo(() => Object.fromEntries((src?.columns || []).map((c) => [c.key, c])), [src]);
  const colByLabel = useMemo(() => Object.fromEntries((src?.columns || []).map((c) => [c.label, c])), [src]);
  const pickable = (src?.columns || []).filter((c) => !isIdColumn(c));
  const spec = useMemo(() => (form ? toSpec(form, ui) : null), [form, ui]);
  const specKey = spec ? JSON.stringify(spec) : '';
  const metaKey = `${editing.name}|${editing.description}|${editing.shared}`;
  const savedKey = useRef(editing.id ? `${specKey}#${metaKey}` : null);
  const dirty = savedKey.current !== `${specKey}#${metaKey}`;

  // Live preview, debounced.
  const [preview, setPreview] = useState({ loading: false, rows: [], error: null });
  useEffect(() => {
    if (!specKey) return undefined;
    setPreview((p) => ({ ...p, loading: true }));
    const t = setTimeout(() => {
      previewCustomReportApi(JSON.parse(specKey), 50)
        .then(({ data }) => setPreview({ loading: false, rows: data?.data || data || [], error: null }))
        .catch((e) => setPreview({ loading: false, rows: [], error: e?.response?.data?.message || 'Could not build the preview.' }));
    }, 450);
    return () => clearTimeout(t);
  }, [specKey]);

  const pickModule = (key) => {
    const s = srcByKey[key];
    const next = blankForm(s);
    setEditing((e) => ({ ...e, form: next }));
    setShown(new Set((SOURCE_UI[key]?.quick || []).slice(0, PRIMARY_FILTERS).map((qq) => qq.field)));
  };
  const pickTemplate = (tkey) => {
    const t = (ui.templates || []).find((x) => x.key === tkey);
    const next = formFromTemplate(src, t);
    setEditing((e) => ({ ...e, form: next, name: e.name?.trim() ? e.name : (t?.title || '') }));
    setShown(new Set((ui.quick || []).filter((qq, i) => i < PRIMARY_FILTERS || (t?.quick && qq.field in t.quick)).map((qq) => qq.field)));
  };

  const save = async (asNew = false) => {
    if (!editing.name?.trim()) {
      setNameError(true); nameRef.current?.focus();
      onError('Give the report a name first.');
      return null;
    }
    if (!form) { onError('Choose a module first.'); return null; }
    if (!form.columns.length) { onError('Choose at least one column.'); return null; }
    setSaving(true);
    const payload = { name: editing.name.trim(), description: editing.description?.trim() || null, shared: !!editing.shared, definition: spec };
    try {
      const { data } = editing.id && !asNew ? await updateCustomReportApi(editing.id, payload) : await createCustomReportApi(payload);
      const row = data?.data || data;
      savedKey.current = `${specKey}#${metaKey}`;
      setEditing((e) => ({ ...e, id: row.id, canEdit: true }));
      onSaved(`"${payload.name}" saved.`);
      return row.id;
    } catch (e) {
      onError(e?.response?.data?.message || 'Save failed.');
      return null;
    } finally { setSaving(false); }
  };

  const saveAndDownload = async () => {
    const id = readOnly ? editing.id : (dirty || !editing.id ? await save() : editing.id);
    if (id) download(id, editing.name);
  };

  const setExtra = (i, ch) => setForm({ extra: form.extra.map((x, k) => (k === i ? { ...x, ...ch } : x)) });
  const hiddenQuick = (ui.quick || []).filter((qq) => !shown.has(qq.field) && colByKey[qq.field]);
  const headers = preview.rows[0] ? Object.keys(preview.rows[0]) : [];
  const n = preview.rows.length;
  const sortType = colByKey[form?.sortField]?.type;
  const fmtCell = (h, v) => {
    if (v == null || v === '') return '—';
    const c = colByLabel[h];
    if (c?.type === 'DATE') return fmtDate(v);
    if (c?.type === 'NUMBER') return Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : String(v);
    if (c?.key === 'status') return statusText(v);
    const s = humanize(v);
    return s.length > 70 ? `${s.slice(0, 67)}…` : s;
  };

  return (
    <Box>
      <Button startIcon={<BackIcon />} onClick={onClose} sx={{ mb: 1 }}>All reports</Button>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>
        {editing.id ? (readOnly ? editing.name : 'Edit report') : 'Create report'}
      </Typography>
      {readOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Someone else created this report. You can download it, or change it and save your own copy.
        </Alert>
      )}

      <Card sx={{ px: { xs: 2, sm: 3 }, py: 1.5, mb: 2.5 }}>
        <SectionTitle>Report</SectionTitle>
        <Row label="Report name">
          <TextField inputRef={nameRef} fullWidth size="small" placeholder="e.g. Disabled users for the March audit"
                     value={editing.name} error={nameError} helperText={nameError ? 'A name is needed to save the report.' : ''}
                     onChange={(e) => { setNameError(false); setMeta({ name: e.target.value }); }} />
        </Row>
        <Row label="Module" hint={src ? src.description : 'What the report is about'}>
          <TextField select fullWidth size="small" value={form?.source || ''} onChange={(e) => pickModule(e.target.value)}
                     inputProps={{ 'aria-label': 'Module' }}
                     SelectProps={{ displayEmpty: true,
                                    renderValue: (k) => (k ? srcByKey[k]?.label : <Box component="span" sx={{ color: 'text.disabled' }}>Choose a module…</Box>),
                                    MenuProps: { PaperProps: { sx: { maxHeight: 460 } } } }}>
            {AREAS.flatMap((a) => {
              const list = sources.filter((s) => s.area === a.key);
              if (!list.length) return [];
              // A heading that would only repeat its single option's name adds nothing.
              const heading = !(list.length === 1 && list[0].label === a.label);
              return [
                heading && (
                  <ListSubheader key={`h-${a.key}`}
                                 sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
                                       color: 'text.secondary', bgcolor: UI.subtle, lineHeight: '30px',
                                       borderTop: `1px solid ${UI.hairline}`, borderBottom: `1px solid ${UI.hairline}` }}>
                    {a.label}
                  </ListSubheader>
                ),
                ...list.map((s) => (
                  <MenuItem key={s.key} value={s.key} sx={{ pl: heading ? 3.5 : 2, py: 0.75, alignItems: 'flex-start', flexDirection: 'column',
                                                            borderTop: heading ? 0 : `1px solid ${UI.hairline}` }}>
                    <Typography variant="body2" fontWeight={600}>{s.label}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'normal', lineHeight: 1.35 }}>{s.description}</Typography>
                  </MenuItem>
                )),
              ].filter(Boolean);
            })}
          </TextField>
        </Row>

        {src && (
          <>
            <Row label="Start from" hint="Optional: fills in the form for you">
              <TextField select fullWidth size="small" value="" SelectProps={{ displayEmpty: true }}
                         onChange={(e) => pickTemplate(e.target.value)} inputProps={{ 'aria-label': 'Start from' }}>
                <MenuItem value="" disabled>Blank report, or pick a ready-made one…</MenuItem>
                {(ui.templates || []).map((t) => (
                  <MenuItem key={t.key} value={t.key}>
                    <Box>
                      <Typography variant="body2" fontWeight={600}>{t.title}</Typography>
                      <Typography variant="caption" color="text.secondary">{t.text}</Typography>
                    </Box>
                  </MenuItem>
                ))}
              </TextField>
            </Row>

            <SectionTitle>Filters · leave empty to include everything</SectionTitle>
            {(ui.quick || []).filter((qq) => shown.has(qq.field) && colByKey[qq.field]).map((qq) => (
              <Row key={qq.field} label={qq.label} top={qq.type === 'chips'}
                   onRemove={() => { setShown((s) => { const x = new Set(s); x.delete(qq.field); return x; });
                                     setForm({ quick: { ...form.quick, [qq.field]: undefined } }); }}>
                {qq.type === 'chips' && <ValuePicker field={qq.field} options={colByKey[qq.field].options || []}
                                                     value={form.quick[qq.field] || []} onChange={(v) => setQuick(qq.field, v)} />}
                {qq.type === 'state' && (
                  <Segmented size="sm" ariaLabel={qq.label} value={form.quick[qq.field] || 'all'} onChange={(v) => setQuick(qq.field, v)}
                             options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Open only' }, { value: 'closed', label: 'Closed only' }]} />
                )}
                {qq.type === 'dates' && <DateRange value={form.quick[qq.field]} onChange={(v) => setQuick(qq.field, v)} />}
              </Row>
            ))}
            {form.extra.map((x, i) => {
              const type = colByKey[x.field]?.type || 'TEXT';
              const conds = CONDITIONS[type];
              const op = conds.some(([o]) => o === x.op) ? x.op : conds[0][0];
              const needsValue = op !== 'IS_NULL' && op !== 'IS_NOT_NULL';
              const inputType = type === 'DATE' ? 'date' : type === 'NUMBER' ? 'number' : 'text';
              return (
                <Row key={`x-${i}`} label="Condition" onRemove={() => setForm({ extra: form.extra.filter((_, k) => k !== i) })}>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <TextField select size="small" value={x.field} sx={{ minWidth: 170 }} inputProps={{ 'aria-label': 'Column' }}
                               onChange={(e) => setExtra(i, { field: e.target.value, op: CONDITIONS[colByKey[e.target.value]?.type || 'TEXT'][0][0], value: '', value2: '' })}>
                      {pickable.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
                    </TextField>
                    <TextField select size="small" value={op} sx={{ minWidth: 150 }} inputProps={{ 'aria-label': 'Condition' }}
                               onChange={(e) => setExtra(i, { op: e.target.value })}>
                      {conds.map(([o, l]) => <MenuItem key={o} value={o}>{l}</MenuItem>)}
                    </TextField>
                    {needsValue && (
                      <TextField size="small" type={inputType} value={x.value ?? ''} placeholder="value" sx={{ width: 160 }}
                                 inputProps={{ 'aria-label': 'Value' }} onChange={(e) => setExtra(i, { value: e.target.value })} />
                    )}
                    {op === 'BETWEEN' && (
                      <>
                        <Typography variant="body2" color="text.secondary">and</Typography>
                        <TextField size="small" type={inputType} value={x.value2 ?? ''} sx={{ width: 160 }}
                                   inputProps={{ 'aria-label': 'Second value' }} onChange={(e) => setExtra(i, { value2: e.target.value })} />
                      </>
                    )}
                  </Box>
                </Row>
              );
            })}
            <Box sx={{ py: 0.5 }}>
              <Button size="small" startIcon={<AddIcon />} onClick={(e) => setAddMenu(e.currentTarget)}>Add filter</Button>
              <Menu anchorEl={addMenu} open={!!addMenu} onClose={() => setAddMenu(null)}>
                {hiddenQuick.map((qq) => (
                  <MenuItem key={qq.field} onClick={() => { setShown((s) => new Set([...s, qq.field])); setAddMenu(null); }}>{qq.label}</MenuItem>
                ))}
                {hiddenQuick.length > 0 && <Divider />}
                <MenuItem onClick={() => {
                  const c = pickable[0];
                  setForm({ extra: [...form.extra, { field: c.key, op: CONDITIONS[c.type][0][0], value: '', value2: '' }] });
                  setAddMenu(null);
                }}>Another condition (any column)…</MenuItem>
              </Menu>
            </Box>

            <SectionTitle>Output</SectionTitle>
            <Row label="Columns" hint="In the order shown" top>
              <Autocomplete multiple fullWidth size="small" options={pickable.map((c) => c.key)} value={form.columns}
                            getOptionLabel={(k) => colByKey[k]?.label || k} disableCloseOnSelect
                            onChange={(_e, v) => setForm({ columns: v })}
                            renderInput={(p) => <TextField {...p} placeholder={form.columns.length ? '' : 'Choose columns'}
                                                           error={!form.columns.length} />} />
            </Row>
            <Row label="Sort by">
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <TextField select size="small" value={form.sortField} sx={{ minWidth: 190 }} inputProps={{ 'aria-label': 'Sort by' }}
                           onChange={(e) => setForm({ sortField: e.target.value })}>
                  {pickable.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
                </TextField>
                <TextField select size="small" value={form.sortDir} sx={{ minWidth: 160 }} inputProps={{ 'aria-label': 'Sort direction' }}
                           onChange={(e) => setForm({ sortDir: e.target.value })}>
                  <MenuItem value="DESC">{sortType === 'DATE' ? 'Newest first' : sortType === 'NUMBER' ? 'Highest first' : 'Z to A'}</MenuItem>
                  <MenuItem value="ASC">{sortType === 'DATE' ? 'Oldest first' : sortType === 'NUMBER' ? 'Lowest first' : 'A to Z'}</MenuItem>
                </TextField>
                <TextField select size="small" value={form.limit} sx={{ minWidth: 200 }} inputProps={{ 'aria-label': 'Row limit' }}
                           onChange={(e) => setForm({ limit: Number(e.target.value) })}>
                  {ROW_LIMITS.map(([v, l]) => <MenuItem key={v} value={v}>Up to {l}</MenuItem>)}
                  {!ROW_LIMITS.some(([v]) => v === form.limit) && <MenuItem value={form.limit}>Up to {Number(form.limit).toLocaleString()} rows</MenuItem>}
                </TextField>
              </Box>
            </Row>
            <Row label="Sharing">
              <FormControlLabel
                control={<Checkbox size="small" checked={!!editing.shared} onChange={(e) => setMeta({ shared: e.target.checked })} />}
                label={<Typography variant="body2">Share with everyone who has Reports access{' '}
                  <Box component="span" sx={{ color: 'text.secondary' }}>(each person sees only the rows they are allowed to see)</Box></Typography>} />
            </Row>
          </>
        )}

        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap',
                   borderTop: `1px solid ${UI.hairline}`, mt: 1.5, pt: 1.5, pb: 0.5 }}>
          {editing.id && !readOnly && (
            <Typography variant="caption" color={dirty ? 'text.secondary' : 'success.main'} sx={{ mr: 'auto' }}>
              {dirty ? 'Unsaved changes' : 'All changes saved'}
            </Typography>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="outlined" startIcon={saving ? <CircularProgress size={16} /> : <SaveIcon />} disabled={saving || !src}
                  onClick={() => save(readOnly)}>
            {readOnly ? 'Save as my copy' : 'Save'}
          </Button>
          <Button variant="contained" startIcon={<DownloadIcon />} disabled={saving || !src || (readOnly && dirty)} onClick={saveAndDownload}>
            Download Excel
          </Button>
        </Box>
      </Card>

      {src && (
        <Card sx={{ overflow: 'hidden' }}>
          <Box sx={{ px: 2.5, py: 1.75, display: 'flex', alignItems: 'center', gap: 1, borderBottom: `1px solid ${UI.hairline}` }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h6" sx={{ lineHeight: 1.2 }}>Preview</Typography>
              <Typography variant="caption" color="text.secondary">
                {preview.loading ? 'Updating…'
                  : preview.error ? 'Something in the form needs fixing.'
                  : n === 0 ? 'No rows match these filters.'
                  : n >= 50 ? 'Showing the first 50 rows. The Excel download has all of them.'
                  : `${n} matching row${n === 1 ? '' : 's'}. The Excel download has the same rows.`}
              </Typography>
            </Box>
            {preview.loading && <CircularProgress size={18} />}
          </Box>
          {preview.error && <Alert severity="warning" sx={{ m: 2 }}>{preview.error}</Alert>}
          {!preview.error && n === 0 && !preview.loading && (
            <EmptyState icon={<ReportIcon />} title="Nothing matches yet" text="Try removing a filter or widening the dates." />
          )}
          {(n > 0 || preview.loading) && !preview.error && (
            <TableContainer sx={{ maxHeight: 520, opacity: preview.loading && n ? 0.55 : 1, transition: 'opacity .15s' }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    {(headers.length ? headers : spec.columns.map((k) => colByKey[k]?.label || k)).map((h) => (
                      <TableCell key={h} sx={{ fontWeight: 700, whiteSpace: 'nowrap', bgcolor: UI.subtle }}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {n === 0
                    ? <SkeletonTableRows rows={5} cols={Math.max(1, spec.columns.length)} />
                    : preview.rows.map((row, i) => (
                      <TableRow key={i} hover>
                        {headers.map((h) => {
                          const wide = /Title|Programme|What|Description|Permission/.test(h);
                          return (
                            <TableCell key={h} sx={{ whiteSpace: wide ? 'normal' : 'nowrap', minWidth: wide ? 180 : undefined }}>
                              {fmtCell(h, row[h])}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      )}
    </Box>
  );
};

export default CustomReportsPage;
