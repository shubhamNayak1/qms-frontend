import { useEffect, useState } from 'react';
import { getRootCauseCategoriesApi } from '../../api/qmsApi';

// Stage 15A (Batch-6) — module-scoped cache so the 32-row catalogue is
// fetched once per session rather than per-render. The hook below
// subscribes any mounted component to the cache.
let _rccCache = null;
let _rccPromise = null;
export const useRootCauseCategories = () => {
  const [cats, setCats] = useState(_rccCache || []);
  useEffect(() => {
    if (_rccCache) return;
    if (!_rccPromise) {
      _rccPromise = getRootCauseCategoriesApi()
        .then((r) => { _rccCache = r.data?.data || []; return _rccCache; })
        .catch(() => { _rccCache = []; return _rccCache; });
    }
    _rccPromise.then((list) => setCats(list));
  }, []);
  return cats;
};

/** The names of the picked categories; a CAPA stores their codes, "MAN_TRAINING,ENV_HVAC". */
export const RootCauseNames = ({ codes }) => {
  const cats = useRootCauseCategories();
  return String(codes || '').split(',').map((c) => c.trim()).filter(Boolean)
    .map((c) => cats.find((x) => x.code === c)?.label || c.replace(/_/g, ' ').toLowerCase()).join(', ');
};
