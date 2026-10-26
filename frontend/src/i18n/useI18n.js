import { useContext } from 'react';
import { I18nContext } from './i18n-context';

/** { lang, t, tx, setLanguage }. */
export function useI18n() {
  return useContext(I18nContext);
}

/** Faqat tarjima funksiyasi: const t = useT(); t('student.tests.title'); t('x', { n: 5 }); t('attempts', { count: 3 }). */
export function useT() {
  return useContext(I18nContext).t;
}

export default useI18n;
