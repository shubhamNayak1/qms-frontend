/**
 * The seven quality registers. One page (RegistersPage) draws all of them from
 * this description: list columns, form fields, what can be done at which
 * status, and the tables inside an entry.
 *
 * Rights: `right` is the permission TYPE and ACTION, e.g. ['OOS', 'MANAGE'].
 */
const opt = (...pairs) => pairs.map(([value, label]) => ({ value, label }));

const LEVELS = opt(['LOW', 'Low'], ['MEDIUM', 'Medium'], ['HIGH', 'High'], ['CRITICAL', 'Critical']);
const PRIORITY = LEVELS;
const SCORE = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
const PHASES = opt(['IA_PRELIMINARY', 'Phase IA: preliminary check'], ['IB_LAB_INVESTIGATION', 'Phase IB: laboratory investigation'],
  ['II_FULL_INVESTIGATION', 'Phase II: full investigation'], ['III_RETESTING', 'Phase III: retesting']);
const OUTCOMES = opt(['INVALIDATED', 'Result invalid: an error was found'], ['CONFIRMED_OOS', 'OOS confirmed'], ['INCONCLUSIVE', 'Inconclusive']);

/** Codes as words, wherever a code is shown. */
const WORDS = {
  CONTRACT_MFG: 'Contract manufacturer', PM: 'Preventive maintenance', IQ: 'IQ', OQ: 'OQ', PQ: 'PQ', PASS: 'Passed', FAIL: 'Failed', DEVIATION: 'Deviation found',
  PENDING_INVESTIGATION: 'Under investigation', PENDING_HEAD_QA: 'QA decision', GENERATED: 'Records collected', UNDER_REVIEW: 'QA decision',
  INITIATED: 'Started', TERMINATED: 'Stopped', SHEWHART_3SIGMA: '3 sigma', NELSON_RUN8: 'Run of seven', CUSUM: 'Slow drift (CUSUM)', STATIC_LIMITS: 'Fixed limits',
  ABOVE_UCL: 'Above upper limit', BELOW_LCL: 'Below lower limit', RUN_ABOVE_TARGET: 'Seven in a row above target', RUN_BELOW_TARGET: 'Seven in a row below target', CUSUM_DRIFT: 'Slow drift',
  MITIGATION_UPDATED: 'Measures changed', RESCORED: 'Scores changed', UNCHANGED: 'Nothing changed',
};
[...PHASES, ...OUTCOMES].forEach((o) => { WORDS[o.value] = o.label; });
export const words = (v) => (v == null || v === '' ? '' : WORDS[v] || (/^[A-Z][A-Z_0-9]+$/.test(v) && v.length > 3 ? v[0] + v.slice(1).toLowerCase().replace(/_/g, ' ') : String(v)));

const COLORS = {
  DRAFT: 'default', PENDING_INVESTIGATION: 'info', PENDING_HEAD_QA: 'warning', CLOSED: 'success', OPEN: 'warning', MITIGATING: 'info', ACCEPTED: 'success',
  PENDING_QUALIFICATION: 'warning', APPROVED: 'success', SUSPENDED: 'warning', DISQUALIFIED: 'error', INITIATED: 'warning', IN_PROGRESS: 'info', COMPLETED: 'success',
  TERMINATED: 'default', GENERATED: 'info', UNDER_REVIEW: 'warning', REJECTED: 'error', IN_SERVICE: 'success', UNDER_MAINTENANCE: 'warning', RETIRED: 'default',
  LOW: 'success', MEDIUM: 'info', HIGH: 'warning', CRITICAL: 'error', PASS: 'success', FAIL: 'error', DEVIATION: 'warning', CONDITIONAL: 'warning', ON: 'success', OFF: 'default',
};
export const statusColor = (s) => COLORS[s] || 'default';

const next = (v) => ({ type: 'date', due: true, ...v });
const f = (name, label, o = {}) => ({ name, label, ...o });
const long = (name, label, o = {}) => ({ name, label, type: 'long', xs: 12, ...o });

/** Makes a draft CAPA with the facts of the entry, filled in by the chosen person. */
const RAISE_CAPA = { label: 'Raise CAPA', path: 'raise-capa', rights: [['OOS', 'MANAGE'], ['OOS', 'DECIDE']], secondary: true,
  fields: [long('reason', 'Reason', { help: 'The product, batch, test and result are copied as well.' }),
    f('assignedToId', 'Who fills in the CAPA', { type: 'capaOwner', xs: 12, required: true })],
  after: (d) => ({ severity: 'success', text: `${d?.linkedCapaNumber || 'The CAPA'} is made as a draft. The chosen person has it on their list to fill in and submit.` }) };

const nextPhase = (row) => PHASES[PHASES.findIndex((p) => p.value === row.oosPhase) + 1];

export const REGISTERS = [
  {
    key: 'oos', label: 'OOS', one: 'OOS', path: 'oos', number: 'recordNumber', name: 'title', right: ['OOS', 'MANAGE'],
    intro: 'Out-of-specification test results and their phased investigation.',
    statuses: ['DRAFT', 'PENDING_INVESTIGATION', 'PENDING_HEAD_QA', 'CLOSED'],
    canEdit: (r) => r.status === 'DRAFT', put: true,
    fields: [
      f('productName', 'Product', { required: true }), f('batchNumber', 'Batch number', { required: true }),
      f('testName', 'Test', { required: true }), f('testMethod', 'Test method'),
      f('specification', 'Specification', { required: true }), f('observedResult', 'Observed result', { required: true }),
      f('sampleReference', 'Sample'), f('limsReference', 'LIMS reference'),
      f('analystName', 'Analyst', { type: 'person' }), f('priority', 'Priority', { options: PRIORITY, initial: 'MEDIUM' }),
      f('dueDate', 'Due', { type: 'date' }), f('title', 'Title', { help: 'Empty: product and batch.' }),
      long('description', 'Description'),
    ],
    columns: [f('recordNumber', 'Number'), f('title', 'Title'), f('testName', 'Test'), f('observedResult', 'Result'), f('oosPhase', 'Phase'), next(f('dueDate', 'Due')), f('status', 'Status', { chip: true })],
    facts: [f('raisedByName', 'Raised by'), f('raisedDate', 'Raised on', { type: 'date' }), f('oosPhase', 'Phase', { hide: (r) => r.status !== 'PENDING_INVESTIGATION' }),
      long('phaseIaNarrative', 'Phase IA: preliminary check'), long('phaseIbNarrative', 'Phase IB: laboratory investigation'), long('phaseIiNarrative', 'Phase II: full investigation'),
      long('phaseIiiNarrative', 'Phase III: retesting'), f('oosOutcome', 'Outcome'), long('outcomeJustification', 'Reason for the outcome'), f('linkedCapaId', 'CAPA', { type: 'capa' })],
    actions: [
      { label: 'Hand in', path: 'submit', when: (r) => r.status === 'DRAFT', confirm: 'The investigation starts. The data can no longer be edited.' },
      { label: 'Record this phase', path: 'advance', when: (r) => r.status === 'PENDING_INVESTIGATION', title: (r) => words(r.oosPhase),
        fields: [
          long('narrative', 'What was done and found', { required: true }),
          f('outcome', 'Next', { xs: 12, options: (r) => [...(nextPhase(r) ? [{ value: '', label: `No result yet: go to ${nextPhase(r).label}` }] : []), ...OUTCOMES], required: (r) => !nextPhase(r), showEmpty: true }),
          long('outcomeJustification', 'Reason for the outcome', { required: true, show: (v) => !!v.outcome }),
          f('linkedCapaId', 'CAPA', { type: 'capa', xs: 12, show: (v, r) => v.outcome === 'CONFIRMED_OOS' && !r?.linkedCapaNumber, help: 'Optional: a CAPA that deals with it already. A new one is made with Raise CAPA.' }),
        ] },
      { ...RAISE_CAPA, when: (r) => r.status !== 'DRAFT' && r.oosOutcome !== 'INVALIDATED' && !r.linkedCapaNumber },
      { label: 'Close', path: 'close', right: ['OOS', 'DECIDE'], notBy: 'raisedById', when: (r) => r.status === 'PENDING_HEAD_QA', fields: [long('comment', 'Comment')] },
      { label: 'Send back', path: 'reject', right: ['OOS', 'DECIDE'], notBy: 'raisedById', secondary: true, when: (r) => r.status === 'PENDING_HEAD_QA', fields: [long('comment', 'Reason', { required: true })] },
    ],
  },
  {
    key: 'oot', label: 'OOT', one: 'trend limit', path: 'oot/rules', number: 'productName', name: 'testName', right: ['OOT', 'RULES'],
    intro: 'Trend limits per product and test. Every result is compared with the limits and with the results before it.',
    statuses: ['ON', 'OFF'], status: (r) => (r.enabled ? 'ON' : 'OFF'),
    canEdit: () => true,
    fields: [
      f('productName', 'Product', { required: true }), f('testName', 'Test', { required: true }),
      f('ruleKind', 'Rule', { xs: 12, required: true, initial: 'SHEWHART_3SIGMA', options: opt(
        ['SHEWHART_3SIGMA', '3 sigma: mean of the earlier results plus or minus 3 standard deviations'], ['NELSON_RUN8', 'Run of seven: seven results in a row on one side of the target'],
        ['CUSUM', 'Slow drift (CUSUM): small shifts that add up'], ['STATIC_LIMITS', 'Fixed limits only']) }),
      f('lcl', 'Lower limit', { type: 'number', xs: 4 }), f('ucl', 'Upper limit', { type: 'number', xs: 4 }), f('targetValue', 'Target', { type: 'number', xs: 4 }),
      f('windowDays', 'Compare with the last (days)', { type: 'number', initial: 90 }), f('enabled', 'Switched on', { type: 'switch', initial: true }), long('notes', 'Notes'),
    ],
    columns: [f('productName', 'Product'), f('testName', 'Test'), f('ruleKind', 'Rule'), f('lcl', 'Lower limit'), f('ucl', 'Upper limit'), f('targetValue', 'Target'), f('status', 'Status', { chip: true })],
    actions: [
      { label: 'Enter result', path: 'results', right: ['OOT', 'RESULTS'], when: (r) => r.enabled,
        fields: [f('observedValue', 'Result', { type: 'number', required: true }), f('batchNumber', 'Batch number')],
        after: (d) => (d ? { severity: 'warning', text: `Out of trend: ${words(d.signalKind).toLowerCase()}. Please answer the signal below.` } : { severity: 'success', text: 'Result saved. It fits the trend.' }) },
    ],
    chart: true,
    parts: [
      { key: 'signals', title: 'Signals', url: (r) => `oot/signals?ruleId=${r.id}`,
        columns: [f('number', 'Number'), f('observedAt', 'Date', { type: 'time' }), f('batchNumber', 'Batch'), f('observedValue', 'Result'), f('signalKind', 'Signal'), f('severity', 'Severity', { chip: true }), f('narrative', 'Answer'), f('acknowledgedByName', 'By'), f('linkedCapaNumber', 'CAPA')],
        rowActions: [{ label: 'Answer', right: ['OOT', 'RESULTS'], when: (s) => !s.acknowledgedAt, url: (s) => `oot/signals/${s.id}/ack`, title: () => 'Answer the signal',
          fields: [long('narrative', 'Assessment and what is done', { required: true }), f('linkedCapaId', 'CAPA', { type: 'capa', xs: 12, show: (v, r) => !r?.linkedCapaNumber })] },
          { ...RAISE_CAPA, right: ['OOT', 'RESULTS'], when: (s) => !s.linkedCapaNumber, url: (s) => `oot/signals/${s.id}/raise-capa`, title: (s) => `Raise CAPA for ${s.number}` }] },
      { key: 'results', title: 'Results', url: (r) => `oot/rules/${r.id}/results`, newestFirst: true,
        columns: [f('observedAt', 'Date', { type: 'time' }), f('batchNumber', 'Batch'), f('value', 'Result'), f('enteredBy', 'Entered by')] },
    ],
  },
  {
    key: 'risk', label: 'Risks (FMEA)', one: 'risk', path: 'risks', number: 'riskNumber', name: 'title', right: ['RISK', 'MANAGE'],
    intro: 'Risk register with FMEA scores: severity x occurrence x detectability = RPN.',
    statuses: ['OPEN', 'MITIGATING', 'ACCEPTED', 'CLOSED'],
    canEdit: (r) => r.status !== 'CLOSED',
    fields: [
      f('title', 'Title', { required: true, xs: 12 }), f('processArea', 'Process or area'), f('productName', 'Product'),
      long('description', 'What can go wrong, why, and with what effect'),
      f('severity', 'Severity', { options: SCORE, required: true, xs: 4, initial: 1, help: '5 = very serious' }), f('occurrence', 'Occurrence', { options: SCORE, required: true, xs: 4, initial: 1, help: '5 = very often' }),
      f('detectability', 'Detectability', { options: SCORE, required: true, xs: 4, initial: 1, help: '5 = hardly noticed' }),
      f('riskSource', 'Source', { initial: 'INTERNAL', options: opt(['INTERNAL', 'Internal'], ['REGULATORY', 'Regulatory'], ['SUPPLIER', 'Supplier'], ['CUSTOMER', 'Customer'], ['ENVIRONMENTAL', 'Environmental']) }),
      f('ownerName', 'Owner', { type: 'person' }), f('reviewFrequencyMonths', 'Review every (months)', { type: 'number', initial: 12 }), f('nextReviewDate', 'Next review', { type: 'date', help: 'Empty: from the interval.' }),
    ],
    score: ['severity', 'occurrence', 'detectability'],
    columns: [f('riskNumber', 'Number'), f('title', 'Title'), f('severity', 'S'), f('occurrence', 'O'), f('detectability', 'D'), f('rpn', 'RPN', { bold: true }), f('riskLevel', 'Level', { chip: true }), f('ownerName', 'Owner'), next(f('nextReviewDate', 'Next review')), f('status', 'Status', { chip: true })],
    facts: [f('rpn', 'RPN'), f('riskLevel', 'Level')],
    warn: (r) => (r.rpn >= 50 && ['OPEN', 'MITIGATING'].includes(r.status)
      ? `This risk is ${words(r.riskLevel).toLowerCase()}. Before it is accepted or closed it needs a measure that is done, with the scores after it, and somebody else than the person who scored it decides.` : null),
    parts: [
      { key: 'controls', title: 'Controls and measures', add: 'Add measure', right: ['RISK', 'MANAGE'], canAdd: (r) => r.status !== 'CLOSED', edit: true, score: ['postSeverity', 'postOccurrence', 'postDetectability'],
        fields: [
          f('kind', 'Kind', { required: true, initial: 'PROPOSED', options: opt(['EXISTING', 'Existing control'], ['PROPOSED', 'Planned measure'], ['IMPLEMENTED', 'Implemented measure']) }), f('ownerName', 'Owner', { type: 'person' }),
          long('description', 'Description', { required: true }), f('due', 'Due', { type: 'date' }), f('completedAt', 'Done on', { type: 'datetime' }),
          f('postSeverity', 'Severity after', { options: SCORE, xs: 4 }), f('postOccurrence', 'Occurrence after', { options: SCORE, xs: 4 }), f('postDetectability', 'Detectability after', { options: SCORE, xs: 4 }),
        ],
        columns: [f('kind', 'Kind'), f('description', 'Description'), f('ownerName', 'Owner'), f('due', 'Due', { type: 'date' }), f('completedAt', 'Done', { type: 'date' }), f('postRpn', 'RPN after', { bold: true })] },
      { key: 'reviews', title: 'Reviews', add: 'Record review', right: ['RISK', 'REVIEW'],
        fields: [
          f('outcome', 'Result', { required: true, xs: 12, options: (r) => (r.status === 'CLOSED' ? opt(['REOPENED', 'Reopen the risk'])
            : opt(['UNCHANGED', 'Nothing changed'], ['RESCORED', 'Scores changed'], ['MITIGATION_UPDATED', 'Measures changed'], ...(r.status === 'ACCEPTED' ? [['REOPENED', 'Reopen the risk']] : [['ACCEPTED', 'Accept the remaining risk']]), ['CLOSED', 'Close the risk'])) }),
          long('narrative', 'What was reviewed', { required: true }), f('nextReviewDate', 'Next review', { type: 'date', help: 'Empty: from the interval.' }),
        ],
        columns: [f('reviewedAt', 'Date', { type: 'time' }), f('reviewedByName', 'By'), f('outcome', 'Result'), f('narrative', 'What was reviewed'), f('nextReviewDate', 'Next', { type: 'date' })] },
    ],
  },
  {
    key: 'supplier', label: 'Suppliers', one: 'supplier', path: 'suppliers', number: 'supplierCode', name: 'legalName', right: ['SUPPLIER', 'MANAGE'],
    intro: 'Suppliers, their approval status and qualifications.',
    statuses: ['DRAFT', 'PENDING_QUALIFICATION', 'APPROVED', 'SUSPENDED', 'DISQUALIFIED'],
    canEdit: () => true,
    fields: [
      f('supplierCode', 'Supplier code', { required: true, lockOnEdit: true }), f('legalName', 'Name', { required: true }),
      f('category', 'Category', { required: true, initial: 'RAW_MATERIAL', options: opt(['RAW_MATERIAL', 'Raw material'], ['PACKAGING', 'Packaging'], ['SERVICES', 'Services'], ['EQUIPMENT', 'Equipment'], ['CONTRACT_MFG', 'Contract manufacturer']) }),
      f('criticality', 'Criticality', { required: true, initial: 'MEDIUM', options: LEVELS }), f('contactEmail', 'E-mail'), f('contactPhone', 'Phone'), f('country', 'Country'),
      f('requalIntervalMonths', 'Qualify again every (months)', { type: 'number', initial: 24 }),
      f('status', 'Status', { initial: 'PENDING_QUALIFICATION', help: 'Approved is set by a qualification.', options: (r) => ['DRAFT', 'PENDING_QUALIFICATION', ...(r.status === 'APPROVED' ? ['APPROVED'] : []), 'SUSPENDED', 'DISQUALIFIED'].map((v) => ({ value: v, label: words(v) })) }),
      f('nextRequalDate', 'Next qualification', { type: 'date' }), long('notes', 'Notes'),
    ],
    columns: [f('supplierCode', 'Code'), f('legalName', 'Name'), f('category', 'Category'), f('criticality', 'Criticality', { chip: true }), f('country', 'Country'), next(f('nextRequalDate', 'Next qualification')), f('status', 'Status', { chip: true })],
    parts: [
      { key: 'qualifications', title: 'Qualifications', add: 'Record qualification', right: ['SUPPLIER', 'QUALIFY'],
        fields: [
          f('kind', 'Kind', { required: true, initial: 'INITIAL', options: opt(['INITIAL', 'First qualification'], ['REQUALIFICATION', 'Repeat qualification'], ['FOR_CAUSE', 'For a special reason']) }),
          f('outcome', 'Outcome', { required: true, options: opt(['APPROVED', 'Approved'], ['CONDITIONAL', 'Approved with conditions'], ['REJECTED', 'Rejected']) }),
          f('assessedAt', 'Assessed on', { type: 'datetime' }), f('auditScore', 'Score (0 to 100)', { type: 'number' }),
          long('narrative', 'Findings', { required: true }), f('reportRef', 'Report number'), f('validUntil', 'Valid until', { type: 'date', help: 'Empty: from the interval.' }),
        ],
        columns: [f('assessedAt', 'Date', { type: 'date' }), f('kind', 'Kind'), f('outcome', 'Outcome', { chip: true }), f('auditScore', 'Score'), f('assessorName', 'By'), f('narrative', 'Findings'), f('validUntil', 'Valid until', { type: 'date' })] },
    ],
  },
  {
    key: 'recall', label: 'Recalls', one: 'recall', path: 'recall', number: 'recallNumber', name: 'productName', right: ['RECALL', 'MANAGE'],
    intro: 'Product recalls with their batches, recovered quantities and notices.',
    statuses: ['DRAFT', 'INITIATED', 'IN_PROGRESS', 'COMPLETED', 'TERMINATED'],
    canEdit: (r) => r.status === 'DRAFT',
    fields: [
      f('productName', 'Product', { required: true, xs: 12 }),
      f('recallClass', 'Class', { required: true, initial: 'II', options: opt(['I', 'Class I: serious danger to health'], ['II', 'Class II: may harm health'], ['III', 'Class III: harm unlikely']) }),
      f('scope', 'Scope', { required: true, initial: 'DOMESTIC', options: opt(['DOMESTIC', 'Own country'], ['INTERNATIONAL', 'Several countries'], ['GLOBAL', 'Worldwide']) }),
      long('reason', 'Reason', { required: true }),
    ],
    columns: [f('recallNumber', 'Number'), f('productName', 'Product'), f('recallClass', 'Class'), f('scope', 'Scope'), f('initiatedAt', 'Started', { type: 'date' }), f('completedAt', 'Finished', { type: 'date' }), f('status', 'Status', { chip: true })],
    facts: [f('initiatedByName', 'Started by'), long('closingNote', 'Closing summary')],
    actions: [
      { label: 'Start recall', path: 'initiate', when: (r) => r.status === 'DRAFT', confirm: 'The recall starts now. Add its batches before.' },
      { label: 'Recovery is running', path: 'progress', when: (r) => r.status === 'INITIATED', confirm: 'Customers and authorities were told and batches come back.' },
      { label: 'Complete recall', path: 'complete', when: (r) => r.status === 'IN_PROGRESS', fields: [long('note', 'Closing summary', { required: true, help: 'How effective was the recall?' })] },
      { label: 'Stop recall', path: 'terminate', secondary: true, when: (r) => ['DRAFT', 'INITIATED', 'IN_PROGRESS'].includes(r.status), fields: [long('note', 'Reason', { required: true })] },
    ],
    parts: [
      { key: 'batches', title: 'Batches', add: 'Add batch', right: ['RECALL', 'MANAGE'], canAdd: (r) => ['DRAFT', 'INITIATED', 'IN_PROGRESS'].includes(r.status), edit: true,
        fields: [f('batchNumber', 'Batch number', { required: true, xs: 12 }), f('manufacturedOn', 'Made on', { type: 'date' }), f('expiresOn', 'Expires on', { type: 'date' }),
          f('quantityShipped', 'Shipped', { type: 'number', xs: 4 }), f('quantityInMarket', 'In the market', { type: 'number', xs: 4 }), f('quantityRecovered', 'Recovered', { type: 'number', xs: 4 }),
          f('disposition', 'What happens with it', { xs: 12, options: opt(['QUARANTINE', 'Quarantine'], ['DESTRUCTION', 'Destruction'], ['REWORK', 'Rework'], ['RETURN_TO_VENDOR', 'Return to vendor']) }), long('notes', 'Notes')],
        columns: [f('batchNumber', 'Batch'), f('expiresOn', 'Expires', { type: 'date' }), f('quantityShipped', 'Shipped'), f('quantityInMarket', 'In market'), f('quantityRecovered', 'Recovered'), f('disposition', 'Decision')] },
      { key: 'notices', title: 'Notices', add: 'Record notice', right: ['RECALL', 'MANAGE'], canAdd: (r) => ['DRAFT', 'INITIATED', 'IN_PROGRESS'].includes(r.status), note: 'Who was told, and when. The app does not send these messages.',
        fields: [f('kind', 'To', { required: true, options: opt(['REGULATOR', 'Authority'], ['DISTRIBUTOR', 'Distributor'], ['CUSTOMER', 'Customer'], ['PUBLIC_NOTICE', 'Public notice']) }), f('sentTo', 'Name', { required: true }),
          f('sentAt', 'Sent on', { type: 'datetime' }), f('subject', 'Subject'), long('body', 'Text')],
        columns: [f('sentAt', 'Date', { type: 'time' }), f('kind', 'To'), f('sentTo', 'Name'), f('subject', 'Subject'), f('sentByName', 'Recorded by')] },
    ],
  },
  {
    key: 'apr', label: 'Product review', one: 'product review', path: 'apr', number: 'aprNumber', name: 'productName', right: ['APR', 'MANAGE'],
    intro: 'Annual product review: collects the quality records of a product and is approved by QA.',
    statuses: ['DRAFT', 'GENERATED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED'],
    canEdit: (r) => ['DRAFT', 'GENERATED', 'REJECTED'].includes(r.status),
    fields: [f('productName', 'Product', { required: true, xs: 12, help: 'Written as in the quality records.' }), f('periodFrom', 'From', { type: 'date', required: true }), f('periodTo', 'To', { type: 'date', required: true }),
      long('narrative', 'Assessment', { help: 'Needed before it goes to QA.' })],
    columns: [f('aprNumber', 'Number'), f('productName', 'Product'), f('periodFrom', 'From', { type: 'date' }), f('periodTo', 'To', { type: 'date' }), f('raisedByName', 'Prepared by'), f('approvedByName', 'Decided by'), f('status', 'Status', { chip: true })],
    facts: [f('raisedByName', 'Prepared by'), f('generatedAt', 'Records collected on', { type: 'time' }), f('approvedByName', 'Decided by'), f('approvedAt', 'Decided on', { type: 'time' })],
    actions: [
      { label: 'Collect records', path: 'generate', secondary: (r) => r.status === 'GENERATED', when: (r) => ['DRAFT', 'GENERATED', 'REJECTED'].includes(r.status) },
      { label: 'Send to QA', path: 'submit', when: (r) => r.status === 'GENERATED', confirm: 'QA decides on it. The text can no longer be edited.' },
      { label: 'Approve', path: 'decide', right: ['APR', 'DECIDE'], notBy: 'raisedById', when: (r) => r.status === 'UNDER_REVIEW', fixed: () => ({ decision: 'APPROVE' }), fields: [long('comment', 'Comment')] },
      { label: 'Reject', path: 'decide', right: ['APR', 'DECIDE'], notBy: 'raisedById', secondary: true, when: (r) => r.status === 'UNDER_REVIEW', fixed: () => ({ decision: 'REJECT' }), fields: [long('comment', 'Reason', { required: true })] },
      { label: 'Close', path: 'close', right: ['APR', 'DECIDE'], when: (r) => r.status === 'APPROVED', confirm: 'The review is finished.' },
    ],
    collected: true,
  },
  {
    key: 'equipment', label: 'Equipment', one: 'equipment', path: 'equipment', number: 'equipmentTag', name: 'name', right: ['EQUIPMENT', 'MANAGE'],
    intro: 'Equipment with qualification (IQ, OQ, PQ), calibration and maintenance.',
    statuses: ['PENDING_QUALIFICATION', 'IN_SERVICE', 'UNDER_MAINTENANCE', 'RETIRED'],
    canEdit: () => true,
    fields: [
      f('equipmentTag', 'Equipment number', { required: true, lockOnEdit: true }), f('name', 'Name', { required: true }), f('manufacturer', 'Manufacturer'), f('model', 'Model'), f('serialNo', 'Serial number'), f('location', 'Location'),
      f('criticality', 'Criticality', { required: true, initial: 'MEDIUM', options: LEVELS }), f('installedOn', 'Installed on', { type: 'date' }),
      f('status', 'Status', { initial: 'PENDING_QUALIFICATION', help: 'New equipment goes into service when IQ, OQ and PQ are passed.', options: (r) => ['PENDING_QUALIFICATION', ...(r.id && r.status === 'PENDING_QUALIFICATION' ? [] : ['IN_SERVICE']), 'UNDER_MAINTENANCE', 'RETIRED'].map((v) => ({ value: v, label: words(v) })) }),
      f('calibrationIntervalMonths', 'Calibration every (months)', { type: 'number', initial: 12 }), f('nextCalibrationOn', 'Next calibration', { type: 'date' }),
      f('pmIntervalMonths', 'Maintenance every (months)', { type: 'number', initial: 6 }), f('nextPmOn', 'Next maintenance', { type: 'date' }), long('notes', 'Notes'),
    ],
    columns: [f('equipmentTag', 'Number'), f('name', 'Name'), f('location', 'Location'), f('criticality', 'Criticality', { chip: true }), next(f('nextCalibrationOn', 'Next calibration')), next(f('nextPmOn', 'Next maintenance')), f('status', 'Status', { chip: true })],
    parts: [
      { key: 'events', title: 'Activities', add: 'Record activity', right: ['EQUIPMENT', 'MANAGE'], canAdd: (r) => r.status !== 'RETIRED',
        fields: [
          f('kind', 'Activity', { required: true, options: opt(['IQ', 'IQ: installation qualification'], ['OQ', 'OQ: operational qualification'], ['PQ', 'PQ: performance qualification'], ['CALIBRATION', 'Calibration'], ['PM', 'Preventive maintenance'], ['REPAIR', 'Repair'], ['DECOMMISSION', 'Take out of service for good']) }),
          f('outcome', 'Result', { required: true, options: opt(['PASS', 'Passed'], ['FAIL', 'Failed: equipment goes to maintenance'], ['DEVIATION', 'Done with a deviation']) }),
          f('performedAt', 'Done on', { type: 'datetime' }), f('nextDueOn', 'Next due', { type: 'date', help: 'Empty: from the interval.' }), f('reportRef', 'Report number', { xs: 12 }),
          long('narrative', 'Remarks', { required: (r, v) => !!v.outcome && v.outcome !== 'PASS' }),
        ],
        columns: [f('performedAt', 'Date', { type: 'date' }), f('kind', 'Activity'), f('outcome', 'Result', { chip: true }), f('performedByName', 'By'), f('narrative', 'Remarks'), f('reportRef', 'Report'), f('nextDueOn', 'Next due', { type: 'date' })] },
    ],
  },
];

export const COLLECTED = { deviations: 'Deviations', complaints: 'Market complaints', changeControls: 'Change controls', capas: 'CAPAs', oos: 'OOS', ootSignals: 'Out-of-trend signals', recalls: 'Recalls', risks: 'Risks' };
