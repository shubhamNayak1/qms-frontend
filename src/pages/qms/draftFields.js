import React, { useEffect, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import { getCcQualitySystemsApi, getCcSubtypesApi, getDeviationsApi, getIncidentsApi } from '../../api/qmsApi';
import { CAPA_SOURCES } from './qmsConstants';

/**
 * The fields the person who raised a record can correct while it is a draft:
 * the same fields as on the create form, for all five record types.
 *
 * Field: { key, label, type, options, xs, required, when(form), clears: [keys] }
 */
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const COMPLAINT_SUBJECTS = ['Product', 'Packing', 'Transportation', 'Labels', 'Drum', 'Shipper', 'Carton', 'Bag'];
export const COMPLAINT_SOURCES = ['Customer', 'Vendor', 'Client', 'Retailer', 'Distributor',
  'Email', 'Phone', 'Portal', 'Field Visit', 'Letter'];
export const COMPLAINT_CATEGORIES = ['Quality', 'Safety', 'Packaging', 'Labeling', 'Delivery', 'Service'];
export const MARKETS = ['US', 'EU', 'JP', 'CN', 'BR', 'MX'];

const text = (key, label, more) => ({ key, label, type: 'text', xs: 6, ...more });
const pick = (key, label, options, more) => ({ key, label, type: 'select', options, xs: 6, ...more });
const day  = (key, label, more) => ({ key, label, type: 'date', xs: 6, ...more });
const flag = (key, label, more) => ({ key, label, type: 'switch', xs: 6, ...more });
const rich = (key, label, more) => ({ key, label, type: 'richtext', xs: 12, ...more });
const PRIORITY = pick('priority', 'Priority', PRIORITIES);
const TITLE = text('title', 'Title', { xs: 12, required: true });

const qualitySystem = (subtype, labels, lists) => [
  pick('qualitySystemCode', labels[0], lists.systems.map((q) => ({ value: q.code, label: q.displayName })),
    { clears: subtype === 'ccSubtypeCode' ? [subtype, 'applicableMarkets'] : [subtype] }),
  pick(subtype, labels[1], (form) => lists.subtypes.filter((s) => s.qualitySystemCode === form.qualitySystemCode)
    .map((s) => ({ value: s.code, label: s.displayName }))),
];

const EarlierDeviation = ({ form, setForm }) => {
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => {
      getDeviationsApi({ search, size: 25 })
        .then(({ data }) => setOptions(data?.data?.content || data?.data || [])).catch(() => setOptions([]));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  const chosen = form.repeatOfDeviationId
    ? options.find((o) => o.id === form.repeatOfDeviationId)
      || { id: form.repeatOfDeviationId, recordNumber: form.repeatOfDeviationNumber } : null;
  return (
    <Autocomplete size="small" fullWidth options={options} value={chosen}
      getOptionLabel={(o) => (o ? [o.recordNumber, o.title].filter(Boolean).join(' — ') : '')}
      isOptionEqualToValue={(a, b) => a?.id === b?.id}
      onInputChange={(_, v, why) => { if (why === 'input') setSearch(v); }}
      onChange={(_, v) => setForm((p) => ({ ...p, repeatOfDeviationId: v?.id || null, repeatOfDeviationNumber: v?.recordNumber || '' }))}
      renderInput={(params) => <TextField {...params} required label="Earlier Deviation" placeholder="Search by number or title…" />} />
  );
};

const FIELDS = {
  capa: (r) => [TITLE, PRIORITY,
    pick('capaType', 'CAPA Type', ['Corrective', 'Preventive', 'Both']),
    // An older source that is no longer offered still shows on its record.
    pick('source', 'Source', !r.source || CAPA_SOURCES.includes(r.source) ? CAPA_SOURCES : [...CAPA_SOURCES, r.source]),
    text('referenceDocumentNo', 'Reference Document No.'),
    text('productName', 'Product Name'), text('batchNumber', 'Batch Number'),
    rich('description', 'Description')],
  deviation: (r, lists) => [TITLE,
    pick('parentIncidentId', 'Parent Incident', lists.incidents, { xs: 12, required: true, number: true }),
    PRIORITY, pick('deviationType', 'Deviation Type', ['Planned', 'Unplanned', 'Temporary']),
    pick('shift', 'Shift', ['General', 'First', 'Second', 'Night']),
    pick('modeOfIntimation', 'Mode of Intimation', ['Verbal', 'Email', 'Telephonic']),
    { key: 'observationDate', label: 'Observation Date / Time', type: 'datetime', xs: 6 },
    day('dueDate', 'Due Date'),
    text('productBatch', 'Product / Batch'), text('batchNumber', 'Batch No.'), text('arNumber', 'AR No.'),
    text('equipmentNo', 'Equipment No.'), text('documentNo', 'Document / SOP No.'), text('processArea', 'Process Area'),
    ...qualitySystem('impactSubtypeCode', ['Impact — Quality System', 'Impact Subtype'], lists),
    pick('category', 'Category (severity)', ['Minor', 'Major', 'Critical']),
    flag('regulatoryReportable', 'Regulatory Reportable'),
    flag('isRepeat', 'Repetitive deviation'),
    { key: 'repeatOfDeviationId', type: 'custom', xs: 6, when: (f) => f.isRepeat, also: ['repeatOfDeviationNumber'],
      render: (p) => <EarlierDeviation {...p} /> },
    rich('description', 'Description')],
  incident: () => [TITLE, PRIORITY,
    pick('incidentSubType', 'Sub-Type', ['LABORATORY', 'GENERAL']),
    pick('incidentType', 'Incident Type', ['Safety', 'Quality', 'Environmental', 'Equipment', 'Personnel']),
    pick('severity', 'Severity', ['Minor', 'Major', 'Critical']),
    text('location', 'Location', { required: true }),
    day('occurrenceDate', 'Occurrence Date', { past: true }), text('reportedBy', 'Reported By'),
    flag('injuryInvolved', 'Injury Involved'),
    rich('immediateAction', 'Immediate Action Taken'), rich('description', 'Description')],
  marketComplaint: () => [TITLE, PRIORITY,
    pick('complaintSubject', 'Subject', COMPLAINT_SUBJECTS), pick('complaintSource', 'Source', COMPLAINT_SOURCES),
    pick('complaintCategory', 'Category', COMPLAINT_CATEGORIES), day('receivedDate', 'Received Date', { past: true }),
    text('customerName', 'Customer / Vendor / Client Name', { required: true }), text('customerCountry', 'Country'),
    text('productName', 'Product Name'), text('batchNumber', 'Batch Number'),
    flag('reportableToAuthority', 'Reportable to Authority'), flag('sampleReturned', 'Sample Returned'),
    day('authorityReportDue', 'Report to the authority by', { when: (f) => f.reportableToAuthority }),
    rich('description', 'Complaint Description')],
  // Shown under the title, type and product fields of the Change Control form.
  changeControl: (r, lists) => [
    pick('changeCategory', 'Change Category', ['Permanent', 'Temporary']),
    text('temporaryPeriodDays', 'Period (days)', { number: true, when: (f) => f.changeCategory === 'Temporary' }),
    text('temporaryBatchesAffected', 'Batches Affected', { number: true, when: (f) => f.changeCategory === 'Temporary' }),
    ...qualitySystem('ccSubtypeCode', ['Change Sought For (Quality System)', 'Quality System Subtype'], lists),
    { key: 'applicableMarkets', label: 'Applicable Markets', type: 'multi', options: MARKETS, xs: 12,
      when: (f) => f.qualitySystemCode === 'PRODUCT' },
    flag('customerNotificationRequired', 'Notify customer after QA approval'),
    text('customerNotificationEmail', 'Customer email', { when: (f) => f.customerNotificationRequired }),
    flag('regulatoryNotificationRequired', 'Notify regulatory authority'),
    text('regulatoryNotificationAuthority', 'Regulatory authority', { when: (f) => f.regulatoryNotificationRequired })],
};

const NEEDS_TAXONOMY = new Set(['deviation', 'changeControl']);

/** The fields with their lists loaded. `on` is false while the record is not an editable draft. */
export const useDraftFields = (moduleKey, record, on) => {
  const [lists, setLists] = useState({ systems: [], subtypes: [], incidents: [] });
  const parentId = record?.parentIncidentId;
  const parentName = record?.parentIncidentNumber;
  useEffect(() => {
    if (!on || !NEEDS_TAXONOMY.has(moduleKey)) return undefined;
    let live = true;
    const rows = (p) => p.then(({ data }) => data?.data?.content || data?.data || []).catch(() => []);
    Promise.all([
      rows(getCcQualitySystemsApi()), rows(getCcSubtypesApi()),
      moduleKey === 'deviation' ? rows(getIncidentsApi({ size: 200, status: 'PENDING_QA_REVIEW' })) : [],
    ]).then(([systems, subtypes, incidents]) => {
      if (!live) return;
      const open = incidents.filter((i) => i.deviationRequired && i.id !== parentId)
        .map((i) => ({ value: i.id, label: `${i.recordNumber} — ${i.title}` }));
      setLists({ systems, subtypes,
        incidents: parentId ? [{ value: parentId, label: parentName || `#${parentId}` }, ...open] : open });
    });
    return () => { live = false; };
  }, [moduleKey, on, parentId, parentName]);
  return on ? FIELDS[moduleKey](record, lists) : [];
};

const keysOf = (fields) => fields.flatMap((f) => [f.key, ...(f.also || [])]);

export const draftForm = (fields, record) => Object.fromEntries(keysOf(fields).map((k) => {
  const f = fields.find((x) => x.key === k);
  const v = record[k];
  if (f?.type === 'switch') return [k, !!v];
  if (f?.type === 'datetime') return [k, v ? String(v).slice(0, 16) : ''];
  return [k, v ?? ''];
}));

/** What Save sends. Codes and numbers left empty are sent as "not given". */
export const draftPayload = (fields, form, record) => {
  const out = { title: form.title ?? record.title, priority: form.priority || record.priority };
  keysOf(fields).forEach((k) => {
    const f = fields.find((x) => x.key === k);
    const v = form[k];
    if (v === undefined) return;
    out[k] = v === '' && (!f || f.number || f.options || ['date', 'datetime'].includes(f.type)) ? null : v;
  });
  return out;
};

const plain = (v) => String(v ?? '').replace(/<[^>]*>/g, '').trim();

/** The first thing that keeps the draft from being sent on, or null. */
export const draftProblem = (fields, form) => {
  const missing = fields.filter((f) => f.required && !plain(form[f.key])).map((f) => f.label);
  if (missing.length) return `Fill in ${missing.join(', ')} before sending the record on.`;
  if (form.isRepeat && !form.repeatOfDeviationId) return 'Repetitive is on: pick the earlier deviation.';
  const now = new Date();
  const today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const ahead = fields.find((f) => f.past && form[f.key] && form[f.key] > today);
  return ahead ? `${ahead.label} cannot be in the future.` : null;
};
