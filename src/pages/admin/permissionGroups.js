/** How permissions are grouped and named on the admin screens. */
const MODULES = [
  ['QMS_CAPA',           'QMS · CAPA'],
  ['QMS_DEVIATION',      'QMS · Deviation'],
  ['QMS_INCIDENT',       'QMS · Incident'],
  ['QMS_COMPLAINT',      'QMS · Market Complaint'],
  ['QMS_CHANGE_CONTROL', 'QMS · Change Control'],
  ['QMS_REGISTERS',      'QMS · Quality registers'],
  ['MOD',    'Menu access'],
  ['DMS',    'Documents (DMS)'],
  ['LMS',    'Training (LMS)'],
  ['REPORT', 'Reports'],
  ['AUDIT',  'Audit trail'],
  ['USER',   'Users'],
  ['ORG',    'Organisation'],
  ['ADMIN',  'Administration'],
  ['SYSTEM', 'System'],
  ['QMS',    'QMS · older permissions, no longer used'],
];
const LABELS = Object.fromEntries(MODULES);
const ORDER  = MODULES.map(([key]) => key);
const rank   = (m) => (ORDER.includes(m) ? ORDER.indexOf(m) : ORDER.indexOf('QMS') - 0.5);

export const moduleLabel = (m) => LABELS[m] || m;

/** [{ module, label, perms }] in reading order, limited to one module and a search text. */
export const groupPermissions = (perms, { module = 'ALL', search = '' } = {}) => {
  const q  = search.trim().toLowerCase();
  const by = {};
  perms.forEach((p) => {
    const m = p.module || 'OTHER';
    if (module !== 'ALL' && m !== module) return;
    if (q && ![p.name, p.displayName, p.description].some((t) => (t || '').toLowerCase().includes(q))) return;
    (by[m] ||= []).push(p);
  });
  return Object.keys(by)
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    // QMS permissions were created in the order of the workflow.
    .map((m) => ({ module: m, label: moduleLabel(m), perms: by[m].sort((a, b) => a.id - b.id) }));
};
