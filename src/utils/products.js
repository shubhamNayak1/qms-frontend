/*
 * The products a customer can buy, alone or together. Which ones are on is a
 * setting of the server (APP_PRODUCTS) that only BaserasTech changes; the
 * server refuses the others, and the screens leave them out.
 */
export const PRODUCTS = {
  DMS: { label: 'Document management', about: 'Controlled documents, their approval, copies and change requests.' },
  LMS: { label: 'Training',            about: 'Training programmes, assignments, exams and certificates.' },
  QMS: { label: 'Quality management',  about: 'Change control, CAPA, deviation, incident and market complaint records.' },
};
export const ALL_PRODUCTS = Object.keys(PRODUCTS);

const QMS_AREAS = ['CAPA', 'DEVIATION', 'INCIDENT', 'CHANGE_CONTROL', 'MARKET_COMPLAINT', 'COMPLAINT',
  'MANAGEMENT_REVIEW', 'MGMT_REVIEW', 'COMMENT_MENTION'];
const LMS_AREAS = ['CERTIFICATES', 'PROGRAMS', 'COURSE'];

/** The product behind a record type, report, message or search kind, or null when every installation has it. Same rule as Product.ofArea on the server. */
export const productOfArea = (area) => {
  const a = String(area || '').toUpperCase();
  if (QMS_AREAS.includes(a) || /^(QMS|RECORD_|WORKFLOW_)/.test(a)) return 'QMS';
  if (LMS_AREAS.includes(a) || /^(LMS|TRAINING)/.test(a)) return 'LMS';
  return /^(DOC|DMS)/.test(a) ? 'DMS' : null;
};

// Remembered so the sign-in page shows the right name at once on the next visit.
const KEY = 'baseras.installation';
const EVERYTHING = { name: process.env.REACT_APP_APP_NAME || 'Baseras QMS', products: ALL_PRODUCTS };
const usable = (x) => (x?.name && Array.isArray(x.products) && x.products.length ? { name: x.name, products: x.products } : null);

export const rememberedInstallation = () => {
  try { return usable(JSON.parse(localStorage.getItem(KEY))) || EVERYTHING; } catch { return EVERYTHING; }
};
/** What the server answered; an older server without this answer has every product. */
export const rememberInstallation = (answer) => {
  const it = usable(answer) || EVERYTHING;
  try { localStorage.setItem(KEY, JSON.stringify(it)); } catch { /* storage denied */ }
  return it;
};
