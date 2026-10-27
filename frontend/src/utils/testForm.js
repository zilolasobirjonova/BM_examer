import { translate } from '../i18n/core';
import { parseLanguage, parseLanguageLevel } from './languageLevels';

// Test formasi mantig'i (backend qoidalari bilan bir xil): boshlang'ich qiymatlar, validatsiya, payload, qulflar.

export const TITLE_MAX = 200;
export const DURATION_MIN = 1;
export const DURATION_MAX = 600;
export const ATTEMPTS_MIN = 1;
export const ATTEMPTS_MAX = 100;

// Tezkor tanlov: 1, 2, 3, Cheksiz (backend'da 0) va maxsus son.
export const ATTEMPT_MODES = ['1', '2', '3', 'unlimited', 'custom'];

export const EMPTY_TEST_FORM = Object.freeze({
  title: '',
  description: '',
  subject: '',
  duration: '30',
  difficulty: 'medium',
  attemptsMode: '1',
  attemptsCustom: '5',
  showResults: 'score_only',
  // Bosqich 13b: aralashtirish standart YOQILGAN (backend default True): har o'quvchiga tartib turlicha, ko'chirib bo'lmaydi.
  shuffleQuestions: true,
  shuffleChoices: true,
  requireFullscreen: false,
  // Bosqich 8: kimlar yecha oladi. 'code' — kod bilan hammaga; 'classes' — faqat tanlangan sinflar (classIds: matn id'lar).
  access: 'code',
  classIds: [],
  // Bosqich 12b: sinf darajalari (saralangan butun sonlar; [] = cheklanmagan). Draft VA active testda o'zgaradi (PUT), completed'da yo'q.
  gradeLevels: [],
  // Bosqich 13b: til va daraja (ixtiyoriy). language: ''|'en'|'ru'; languageLevel: ''|A1..C1 (til tanlansa majburiy).
  language: '',
  languageLevel: '',
});

export function attemptsToMode(maxAttempts) {
  if (maxAttempts === 0) return { attemptsMode: 'unlimited', attemptsCustom: '5' };
  if (maxAttempts >= 1 && maxAttempts <= 3) return { attemptsMode: String(maxAttempts), attemptsCustom: '5' };
  return { attemptsMode: 'custom', attemptsCustom: String(maxAttempts) };
}

export function testToForm(test) {
  if (!test) return { ...EMPTY_TEST_FORM };
  return {
    title: test.title ?? '',
    description: test.description ?? '',
    subject: test.subject != null ? String(test.subject) : '',
    duration: String(test.duration_minutes ?? EMPTY_TEST_FORM.duration),
    difficulty: test.difficulty ?? 'medium',
    ...attemptsToMode(test.max_attempts ?? 1),
    showResults: test.show_results ?? 'score_only',
    shuffleQuestions: Boolean(test.shuffle_questions),
    shuffleChoices: Boolean(test.shuffle_choices),
    requireFullscreen: Boolean(test.require_fullscreen),
    access: test.access === 'classes' ? 'classes' : 'code',
    classIds: (test.assigned_classes ?? []).map(String),
    gradeLevels: [...new Set((test.grade_levels ?? []).map(Number))].sort((a, b) => a - b),
    language: parseLanguage(test.language),
    languageLevel: parseLanguage(test.language) ? parseLanguageLevel(test.language_level) : '',
  };
}

const isIntString = (value) => /^\d+$/.test(String(value).trim());

/** Forma qiymatidan backend `max_attempts` ga (noto'g'ri bo'lsa null). */
export function attemptsValue(values) {
  if (values.attemptsMode === 'unlimited') return 0;
  if (values.attemptsMode === 'custom') return isIntString(values.attemptsCustom) ? Number(values.attemptsCustom) : null;
  return Number(values.attemptsMode);
}

/**
 * `includeAccess` — yaratishda true (access + assigned_classes), tahrirlashda false: tayinlash Sozlamalar tabidagi alohida
 * "Kim yecha oladi" kartasi orqali (`POST /tests/{id}/assign/`) saqlanadi, shuning uchun PUT uni bosib ketmaydi.
 * access='code' da assigned_classes YUBORILMAYDI.
 */
export function formToPayload(values, { includeAccess = true } = {}) {
  const payload = {
    title: values.title.trim(),
    description: values.description.trim(),
    subject: Number(values.subject),
    duration_minutes: Number(values.duration),
    difficulty: values.difficulty,
    max_attempts: attemptsValue(values),
    show_results: values.showResults,
    shuffle_questions: values.shuffleQuestions,
    shuffle_choices: values.shuffleChoices,
    require_fullscreen: Boolean(values.requireFullscreen),
    // Daraja PUT/POST bilan saqlanadi (tayinlash esa alohida /assign/ kartasida): ikkalasi bir-birini bosib ketmaydi.
    grade_levels: [...new Set((values.gradeLevels ?? []).map(Number))].sort((a, b) => a - b),
    // Til yo'q bo'lsa ikkalasi ham '' (backend: language_level uchun language shart).
    language: parseLanguage(values.language),
    language_level: parseLanguage(values.language) ? parseLanguageLevel(values.languageLevel) : '',
  };
  if (includeAccess) {
    payload.access = values.access === 'classes' ? 'classes' : 'code';
    if (payload.access === 'classes') payload.assigned_classes = (values.classIds ?? []).map(Number);
  }
  return payload;
}

/** @returns {Record<string,string>} maydon -> xato (bo'sh obyekt = yaroqli) */
export function validateTestForm(values) {
  const errors = {};
  const title = values.title.trim();
  if (!title) errors.title = translate('teacher.form.errors.titleRequired');
  else if (title.length > TITLE_MAX) errors.title = translate('teacher.form.errors.titleTooLong', { max: TITLE_MAX });

  if (!values.subject) errors.subject = translate('teacher.form.errors.subject');

  const duration = String(values.duration).trim();
  if (!isIntString(duration) || Number(duration) < DURATION_MIN || Number(duration) > DURATION_MAX) {
    errors.duration = translate('teacher.form.errors.duration', { min: DURATION_MIN, max: DURATION_MAX });
  }

  if (values.attemptsMode === 'custom') {
    const n = String(values.attemptsCustom).trim();
    if (!isIntString(n) || Number(n) < ATTEMPTS_MIN || Number(n) > ATTEMPTS_MAX) {
      errors.attemptsCustom = translate('teacher.form.errors.attempts', { min: ATTEMPTS_MIN, max: ATTEMPTS_MAX });
    }
  }
  if (parseLanguage(values.language) && !parseLanguageLevel(values.languageLevel)) errors.languageLevel = translate('teacher.form.errors.level');
  if (values.access === 'classes' && (values.classIds ?? []).length === 0) errors.classIds = translate('teacher.form.errors.classes');
  return errors;
}

/** Backend maydon nomi -> forma maydoni. */
// `require_fullscreen` ATAYIN yo'q: Switch'da maydon xatosi joyi yo'q, shuning uchun backend xatosi forma tepasidagi bannerda chiqadi.
export const TEST_FIELD_MAP = Object.freeze({
  title: 'title',
  description: 'description',
  subject: 'subject',
  duration_minutes: 'duration',
  difficulty: 'difficulty',
  max_attempts: 'attemptsCustom',
  show_results: 'showResults',
  shuffle_questions: 'shuffleQuestions',
  shuffle_choices: 'shuffleChoices',
  assigned_classes: 'classIds',
  grade_levels: 'gradeLevels',
  language: 'language',
  language_level: 'languageLevel',
});

/** Holat bo'yicha o'zgartirib bo'lmaydigan forma maydonlari (backend LOCKED_WHEN_NOT_DRAFT bilan mos). */
export function lockedFields(status) {
  if (status === 'completed') return new Set(Object.keys(EMPTY_TEST_FORM));
  if (status === 'active') {
    return new Set(['subject', 'duration', 'difficulty', 'attemptsMode', 'attemptsCustom', 'shuffleQuestions', 'shuffleChoices', 'requireFullscreen']);
  }
  return new Set();
}
