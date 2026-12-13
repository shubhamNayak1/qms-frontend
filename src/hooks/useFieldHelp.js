import { useEffect, useState } from 'react';
import { getFieldHelpForModuleApi } from '../api/fieldHelpApi';

/**
 * Phase 4 Stage 9F — Fetch the admin-editable help-text map for a
 * module and keep it in a tiny per-tab module-level cache so that
 * every mount within the same session is a zero-network read.
 *
 * Returns { get(fieldKey) -> string|undefined } so callers write:
 *   const help = useFieldHelp('COMMON');
 *   <TextField ... helperText={help.get('title')} />
 */

// module-level cache: moduleKey -> { fieldKey -> helpText }
const cache = new Map();
// moduleKey -> Promise (de-dup in-flight fetches)
const inFlight = new Map();

const fetchOnce = (module) => {
  if (cache.has(module)) return Promise.resolve(cache.get(module));
  if (inFlight.has(module)) return inFlight.get(module);
  const p = getFieldHelpForModuleApi(module)
    .then((r) => {
      const map = r?.data?.data || {};
      cache.set(module, map);
      inFlight.delete(module);
      return map;
    })
    .catch(() => {
      // network error → store an empty map so we don't hammer
      cache.set(module, {});
      inFlight.delete(module);
      return {};
    });
  inFlight.set(module, p);
  return p;
};

const useFieldHelp = (module) => {
  const [map, setMap] = useState(cache.get(module) || {});

  useEffect(() => {
    let cancelled = false;
    fetchOnce(module).then((m) => { if (!cancelled) setMap(m); });
    return () => { cancelled = true; };
  }, [module]);

  return {
    get: (fieldKey) => map?.[fieldKey],
  };
};

// Exposed so the admin tab can bust the cache after an edit.
export const invalidateFieldHelp = (module) => {
  if (module) cache.delete(module); else cache.clear();
};

export default useFieldHelp;
