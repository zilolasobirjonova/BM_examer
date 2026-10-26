import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getLanguage, startCrossTabSync, subscribe } from './core';
import { I18nContext, makeApi } from './i18n-context';

/**
 * Til holati provayderi: til o'zgarganda (LanguageSwitcher yoki boshqa tab) pastdagi `useT()/useI18n()` iste'molchilari
 * qayta renderlanadi. Til paketi `initI18n()` (main.jsx) yoki `setLanguage()` bilan OLDINDAN yuklanadi.
 */
export function I18nProvider({ children }) {
  const lang = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  const value = useMemo(() => makeApi(lang), [lang]);

  useEffect(() => startCrossTabSync(), []);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export default I18nProvider;
