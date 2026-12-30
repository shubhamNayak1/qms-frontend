import { useEffect, useState } from 'react';
import { getDocTypesApi } from '../../api/dmsApi';

// Loaded once and shared, so every screen can name a type without asking again.
let types = [];
let loading = null;
const listeners = new Set();

export const loadDocTypes = () => {
  loading = getDocTypesApi().then(({ data }) => {
    types = data?.data || [];
    listeners.forEach((f) => f(types));
    return types;
  }).catch(() => { loading = null; return types; });
  return loading;
};

export const useDocTypes = () => {
  const [list, setList] = useState(types);
  useEffect(() => {
    listeners.add(setList);
    if (!loading) loadDocTypes(); else setList(types);
    return () => { listeners.delete(setList); };
  }, []);
  return list;
};

const words = (code) => String(code).toLowerCase().split('_').map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');

/** Short name of a type: "SOP – Standard Operating Procedure" is shown as "SOP". */
export const categoryLabel = (code) => {
  if (!code) return '—';
  const name = types.find((t) => t.code === code)?.name;
  return name ? name.split(' – ')[0] : code === 'SOP' ? 'SOP' : words(code);
};

/** Details an admin can make mandatory; the same keys as on the server. */
export const DETAIL_FIELDS = [
  ['description', 'Description'], ['department', 'Department'], ['site', 'Site'], ['process', 'Process'], ['riskLevel', 'Risk level'],
  ['retentionCategory', 'Retention category'], ['tags', 'Tags'], ['reviewDate', 'Review date'], ['expiryDate', 'Expiry date'],
];

export const RISK_LEVELS = [['LOW', 'Low'], ['MEDIUM', 'Medium'], ['HIGH', 'High']];
export const riskLabel = (v) => RISK_LEVELS.find(([k]) => k === v)?.[1];
