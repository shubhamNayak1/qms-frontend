import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import enIN from './catalogs/en-IN.json';
import enUS from './catalogs/en-US.json';

/**
 * Block #22 — minimal in-house i18n.
 *
 * Why not react-i18next: avoids a new dep + bundle, and the catalog is
 * small enough that a flat JSON lookup covers every current need. The
 * hook signature matches react-i18next's `useTranslation().t(k, vars)`
 * so a swap to that library later is mechanical.
 *
 * Locale resolution:
 *   1. localStorage.locale (user override)
 *   2. navigator.language if we have a matching catalog
 *   3. 'en-IN' default
 *
 * Interpolation: {{var}} replaced from the `vars` object passed to t().
 */

const CATALOGS = { 'en-IN': enIN, 'en-US': enUS };
const AVAILABLE = Object.keys(CATALOGS);

function resolveInitial() {
  try {
    const saved = localStorage.getItem('locale');
    if (saved && CATALOGS[saved]) return saved;
  } catch { /* storage denied */ }
  const nav = (navigator.language || 'en-IN');
  if (CATALOGS[nav]) return nav;
  const prefix = nav.split('-')[0];
  const fallback = AVAILABLE.find(l => l.startsWith(prefix + '-'));
  return fallback || 'en-IN';
}

const I18nContext = createContext({
  locale: 'en-IN',
  setLocale: () => {},
  t: (k) => k,
  availableLocales: AVAILABLE,
});

function interpolate(s, vars) {
  if (!s || !vars) return s;
  return s.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) =>
    vars[k] == null ? '' : String(vars[k]));
}

export const I18nProvider = ({ children }) => {
  const [locale, setLocale] = useState(resolveInitial);

  useEffect(() => {
    try { localStorage.setItem('locale', locale); } catch { /* ignore */ }
    try { document.documentElement.lang = locale; } catch { /* ignore */ }
  }, [locale]);

  const value = useMemo(() => {
    const cat = CATALOGS[locale] || CATALOGS['en-IN'];
    const t = (key, vars) => {
      const raw = cat[key];
      if (raw == null) return key;   // fall back to the key itself for easy triage
      return interpolate(raw, vars);
    };
    return { locale, setLocale, t, availableLocales: AVAILABLE };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);

/** Intl-backed formatting helpers — scoped to the active locale. */
export const useFormats = () => {
  const { locale } = useI18n();
  return useMemo(() => ({
    date:   (v) => v ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(v)) : '',
    dt:     (v) => v ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v)) : '',
    number: (v) => v == null ? '' : new Intl.NumberFormat(locale).format(v),
    pct:    (v) => v == null ? '' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(v),
  }), [locale]);
};
