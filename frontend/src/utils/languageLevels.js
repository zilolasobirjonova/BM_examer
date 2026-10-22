// Til darajasi (A1..C1) yordamchilari (Bosqich 13b). Backend: Test.language ''|'en'|'ru', Test.language_level ''|daraja,
// User.english_level / User.russian_level ''|daraja. Ro'yxat doimiy (backend `LANGUAGE_LEVELS` tartibida) — GET endpoint yo'q.

export const LANGUAGE_LEVELS = Object.freeze(['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']);

export const LANGUAGES = Object.freeze(['en', 'ru']);
export const LANGUAGE_LABELS = Object.freeze({ en: 'Ingliz tili', ru: 'Rus tili' });
// Foydalanuvchi maydoni nomi: til -> User.<field>
export const LEVEL_FIELD_BY_LANGUAGE = Object.freeze({ en: 'english_level', ru: 'russian_level' });

/** 'en' -> "Ingliz tili"; noma'lum/bo'sh -> "". */
export const languageName = (language) => LANGUAGE_LABELS[language] || '';

/** Yaroqli daraja bo'lsa o'zi, aks holda ''. */
export function parseLanguageLevel(value) {
  return LANGUAGE_LEVELS.includes(value) ? value : '';
}

/** Select uchun: [{value:'', label:emptyLabel}, {value:'A1', label:'A1'}, ...] */
export function languageLevelOptions(emptyLabel = 'Tanlanmagan') {
  const list = LANGUAGE_LEVELS.map((l) => ({ value: l, label: l }));
  return emptyLabel ? [{ value: '', label: emptyLabel }, ...list] : list;
}

/** Til select'i: Yo'q / Ingliz tili / Rus tili. */
export function languageOptions(emptyLabel = "Yo'q") {
  return [{ value: '', label: emptyLabel }, ...LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))];
}

/** ('en','B1') -> "Ingliz tili · B1"; faqat til -> "Ingliz tili"; til yo'q -> "". */
export function formatLanguage(language, level) {
  const name = languageName(language);
  if (!name) return '';
  const lvl = parseLanguageLevel(level);
  return lvl ? `${name} · ${lvl}` : name;
}

/** Foydalanuvchining shu tildagi darajasi ('' = yo'q yoki til noma'lum). */
export function userLevelFor(user, language) {
  const field = LEVEL_FIELD_BY_LANGUAGE[language];
  return field ? parseLanguageLevel(user?.[field]) : '';
}

/** Olimpiada testi belgisi: title "Olimpiada" bilan boshlansa (backend seed nomlari: "Olimpiada: ..."). */
export const isOlympiad = (test) => String(test?.title ?? '').trim().toLowerCase().startsWith('olimpiada');

/** Yaroqli til bo'lsa o'zi, aks holda ''. */
export const parseLanguage = (value) => (LANGUAGES.includes(value) ? value : '');
