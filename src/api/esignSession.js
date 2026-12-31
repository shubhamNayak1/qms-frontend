/**
 * 21 CFR Part 11 — every create / update / disable / void / workflow change
 * is electronically signed (password + reason). The server answers a good
 * signature with a short-lived token; the change request carries it in the
 * X-ESign-Token header (see the axios client and the backend
 * SignatureGateFilter).
 *
 * One signature covers one user action. An action may send several requests
 * back to back (create a record, then attach its files, then submit it), so
 * the token stays usable while those requests keep coming — at most
 * CHAIN_IDLE_MS apart — and is then dropped. The next change asks again.
 */

export const ESIGN_HEADER = 'X-ESign-Token';

const CHAIN_IDLE_MS = 4000;

let current = null; // { token, expiresAt, lastUsed }

export const setSignature = (token, ttlSeconds = 120, password = null) => {
  if (!token) return;
  const now = Date.now();
  current = { token, expiresAt: now + Math.max(10, ttlSeconds - 5) * 1000, lastUsed: now, password };
  setTimeout(() => { if (current?.token === token) current.password = null; }, 30000);
};

/** The token of the action being signed now, or null when a new signature is needed. */
export const takeSignature = () => {
  if (!current) return null;
  const now = Date.now();
  if (now >= current.expiresAt || now - current.lastUsed > CHAIN_IDLE_MS) {
    current = null;
    return null;
  }
  current.lastUsed = now;
  return current.token;
};

/**
 * The password just verified, for a workflow step that belongs to the same
 * click as the save before it: the server checks it once more with the step.
 * It is handed out once and never kept longer than the signature.
 */
export const takeSignedPassword = () => {
  if (!takeSignature()) return null;
  const { password } = current;
  current.password = null;
  return password;
};

/** Keep the signature alive while the action's requests are still running. */
export const touchSignature = (token) => {
  if (current && current.token === token) current.lastUsed = Date.now();
};

export const clearSignature = () => { current = null; };

// Every button the user presses is an action of its own and is signed on its own.
if (typeof window !== 'undefined') {
  window.addEventListener('click', (e) => {
    if (e.isTrusted && e.target?.closest?.('button, a, [role="button"], [role="menuitem"], [role="switch"], input[type="checkbox"]')) clearSignature();
  }, true);
}

// Changes that are not signed — keep in step with the backend
// SignatureGateFilter: sign-in and MFA, the e-sign call itself, reads sent as
// POST, notification read state and personal preferences, a trainee's own
// progress, editor image paste and machine ingest.
const EXEMPT = [
  /^\/api\/v1\/auth\//,
  /^\/api\/v1\/security\/(totp|webauthn|devices)\//,
  /^\/api\/v1\/inapp-notify\//,
  /^\/api\/v1\/notify\/(prefs|digest)\/mine$/,
  /^\/api\/v1\/notifications\/me\/prefs\//,
  /^\/api\/v1\/qms\/saved-views(\/.*)?$/,
  /^\/api\/v1\/dms\/my\//,
  /^\/api\/v1\/dms\/(look\/sample|import\/check)$/,
  /^\/api\/v1\/mobile\/devices(\/.*)?$/,
  /^\/api\/v1\/reports\/custom\/preview$/,
  /^\/api\/v1\/dms\/written\/preview$/,
  /^\/api\/v1\/reports\/dashboard\/export\//,
  /^\/api\/v1\/reports\/bi\/refresh$/,
  /^\/api\/v1\/admin\/pdf-templates\/sample$/,
  /^\/api\/v1\/admin\/email\/templates\/[^/]+\/preview$/,
  /^\/api\/v1\/admin\/erp-connectors\/\d+\/ping$/,
  /^\/api\/v1\/admin\/smtp\/test-send$/,
  /^\/api\/v1\/search(\/.*)?$/,
  /^\/api\/v1\/lms\/enrollments\/\d+\/progress$/,
  /^\/api\/v1\/lms\/enrollments\/\d+\/assessment\/start$/,
  /^\/api\/v1\/dms\/inline-images$/,
  /^\/api\/v1\/qms\/oot\/ingest$/,
  /^\/api\/v1\/integration\/connectors\/\d+\/ingest$/,
];

const WRITE = new Set(['post', 'put', 'patch', 'delete']);

export const pathOf = (url = '') => {
  let p = url;
  try { if (/^https?:/i.test(p)) p = new URL(p).pathname; } catch { /* keep */ }
  return p.split('?')[0].split('#')[0];
};

export const needsSignature = (method, url, currentUserId) => {
  if (!WRITE.has(String(method || 'get').toLowerCase())) return false;
  const path = pathOf(url);
  if (!path.startsWith('/api/')) return false;
  if (EXEMPT.some((re) => re.test(path))) return false;
  const own = path.match(/^\/api\/v1\/users\/(\d+)\/change-password$/);
  if (own && currentUserId != null && String(currentUserId) === own[1]) return false;
  return true;
};

const VERBS = {
  disable: 'Disable', enable: 'Enable', void: 'Void', activate: 'Activate', deactivate: 'Deactivate',
  approve: 'Approve', reject: 'Reject', submit: 'Submit', close: 'Close', cancel: 'Cancel',
  reopen: 'Reopen', publish: 'Publish', withdraw: 'Withdraw', obsolete: 'Make obsolete',
  archive: 'Archive', complete: 'Complete', revoke: 'Revoke', 'revoke-all': 'Revoke all',
  remove: 'Remove', end: 'End', unlock: 'Unlock', clone: 'Clone', decide: 'Decide',
  transition: 'Move', assign: 'Assign', waive: 'Waive', drop: 'Drop', 'run-now': 'Run now',
  run: 'Run', execute: 'Execute', generate: 'Generate', upload: 'Upload', import: 'Import',
  bulk: 'Bulk change', 'new-version': 'New version of', 'admin-reset-password': 'Reset password of',
  'spawn-capa': 'Raise CAPA from', 'spawn-deviation': 'Raise deviation from', attest: 'Attest',
};

const human = (s) => String(s || '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Plain words for what a request changes, shown as "Signing for" in the dialog. */
export const describeChange = (method, url) => {
  const segs = pathOf(url).split('/').filter(Boolean).filter((s) => s !== 'api' && !/^v\d+$/.test(s));
  const last = segs[segs.length - 1] || '';
  const verb = VERBS[last];
  const nouns = segs.filter((s) => !/^\d+$/.test(s) && !VERBS[s] && !s.startsWith('{'));
  const ids = segs.filter((s) => /^\d+$/.test(s));
  const what = human(nouns.slice(-2).join(' › ')) || 'record';
  const ref = ids.length ? ` #${ids[ids.length - 1]}` : '';
  const m = String(method).toLowerCase();
  if (verb) return `${verb} ${what}${ref}`;
  if (m === 'post') return `Create ${what}${ids.length ? ` (on #${ids[0]})` : ''}`;
  if (m === 'delete') return `Remove ${what}${ref}`;
  return `Update ${what}${ref}`;
};
