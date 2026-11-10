import { lazyLabels, translate } from '../i18n/core';

// Backend xato formatlarini insoniy matnga aylantiradi.
//
// Qo'llab-quvvatlanadigan shakllar:
//   {detail: "...", code: "..."}          (ApiError, simplejwt)
//   {field: ["xato", ...], ...}           (DRF maydon xatolari)
//   {non_field_errors: ["..."]}
//   ["xato", ...] yoki "matn"
//   javob yo'q (tarmoq / timeout), 5xx (HTML bo'lishi mumkin)

// Barcha matnlar tarjima kalitlaridan (i18n namespace `errors`): til o'zgarsa xabarlar ham o'zgaradi.
// MA'LUM CHEKLOV: backend `detail` matni hozircha faqat o'zbekcha — kod bo'yicha maslahat (hint) esa tilga mos tarjimalanadi.

/** Umumiy xato matnlari (chaqiruv vaqtida tilga mos): errors.generic / network / timeout / server / throttle. */
export const genericError = () => translate('errors.generic');
export const networkError = () => translate('errors.network');
export const timeoutError = () => translate('errors.timeout');
export const serverError = () => translate('errors.server');
export const throttleError = () => translate('errors.throttle');

export const throttleMessage = (seconds) =>
  seconds > 0 ? translate('errors.throttleSeconds', { count: seconds }) : throttleError();

// Kod bo'yicha qo'shimcha yo'l-yo'riq (backend xabari `message` da QOLADI, bu — undan KEYIN ko'rsatiladigan maslahat).
// Matnlar: locales/<til>/errors.js `hint.<kod>`. Bu ro'yxat (src/utils/codeHints.test.js backend/apps ni skanerlaydi) va
// i18n parite testi bilan sinxron saqlanadi: yangi kod qo'shilsa — shu ro'yxatga VA uchala tilning errors.hint ga.
export const CODE_HINT_CODES = Object.freeze([
  'user_has_data', 'last_admin', 'already_requested', 'no_pending_request',
  'test_not_active', 'max_attempts_reached', 'time_expired', 'already_submitted',
  'too_many_choices', 'invalid_question', 'invalid_choice', 'no_active_attempt',
  'attempt_not_completed', 'test_has_attempts', 'no_questions', 'test_not_draft',
  'invalid_transition', 'cannot_delete_self', 'subject_in_use', 'empty_bank',
  'invalid_questions', 'conflict', 'invalid_file', 'file_required',
  'invalid_target', 'invalid_format', 'invalid_filter', 'invalid_token',
  'class_in_use', 'invalid_class', 'no_assigned_classes', 'test_completed',
  'attempt_taken_over', 'invalid_device_id', 'invalid_order', 'invalid_ordering',
  'password_change_required', 'cannot_reset_self', 'user_inactive', 'import_errors',
  'too_many_rows', 'file_too_large', 'invalid_file_type', 'missing_column',
  'empty_file', 'invalid_name_order', 'invalid_response', 'forbidden',
  'invalid_grade_level', 'invalid_grade', 'invalid_language', 'invalid_language_level',
  'zero_max_score', 'not_found', 'certificate_unavailable', 'attempt_not_finished',
  'certificate_not_found',
  // Sinf jamlama jadvali va 1-o'rin sertifikati:
  'invalid_tests', 'no_tests', 'test_not_in_class', 'multiple_tests_per_subject',
  'certificate_not_eligible', 'tie_for_first', 'student_not_first',
  // Qisqa javobli savol turi:
  'invalid_text_answer', 'answer_too_long',
  // Javoblar kaliti (javobsiz Word import): faollashtirishda javobsiz savol bor; kalitni saqlashdagi xatolar (Response, ApiError emas):
  'questions_need_answers', 'answer_key_errors', 'invalid_points',
]);

/** code -> tarjima qilingan maslahat (getter: o'qilganda joriy tilda). `CODE_HINTS[code]` yo'q kod uchun undefined. */
export const CODE_HINTS = lazyLabels('errors.hint', CODE_HINT_CODES);

/** Login xatosi: backend "Username yoki parol noto'g'ri." deydi; ilovada maydon yorlig'i "Login" — matn BITTA joyda izchil. */
export const loginFailedMessage = () => translate('errors.loginFailed');

/** Retry-After (soniya yoki HTTP sana) -> butun soniya; yaroqsiz bo'lsa null. */
export function parseRetryAfter(headers, now = Date.now()) {
  if (!headers) return null;
  const raw = typeof headers.get === 'function' ? headers.get('retry-after') : (headers['retry-after'] ?? headers['Retry-After']);
  if (raw == null || raw === '') return null;
  const text = String(raw).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const date = Date.parse(text);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

function flatten(value) {
  if (value == null) return [];
  if (typeof value === 'string') return [value];
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === 'object') return Object.values(value).flatMap(flatten);
  return [];
}

function looksLikeHtml(text) {
  return /^\s*<(!doctype|html|head|body)/i.test(text);
}

/**
 * Xatoni tahlil qiladi.
 * @returns {{message: string, fieldErrors: Record<string,string>, status: number|null, code: string|null}}
 *   fieldErrors — faqat maydonga tegishli xatolar (`non_field_errors`/`detail` bu yerga tushmaydi).
 */
export function parseApiError(error, fallback = genericError()) {
  const result = { message: fallback, fieldErrors: {}, status: null, code: null, retryAfter: null, hint: null };

  if (!error) return result;

  // Axios bo'lmagan oddiy Error
  const isAxios = Boolean(error.isAxiosError || error.response || error.request);
  if (!isAxios) {
    if (typeof error === 'string') result.message = error;
    else if (error.message) result.message = error.message;
    return result;
  }

  const response = error.response;
  if (!response) {
    result.message = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' ? timeoutError() : networkError();
    return result;
  }

  const { status, data } = response;
  result.status = status;

  // Throttle: backend matni (ingliz tilida bo'lishi mumkin) o'rniga tilga mos xabar + kutish vaqti.
  if (status === 429) {
    result.retryAfter = parseRetryAfter(response.headers);
    result.code = 'throttled';
    result.message = throttleMessage(result.retryAfter);
    return result;
  }

  if (status >= 500) {
    result.message = serverError();
    return result;
  }

  if (typeof data === 'string') {
    if (data.trim() && !looksLikeHtml(data)) result.message = data.trim();
    else result.message = statusFallback(status, fallback);
    return result;
  }

  if (Array.isArray(data)) {
    const msgs = flatten(data);
    result.message = msgs.length ? msgs.join(' ') : statusFallback(status, fallback);
    return result;
  }

  if (data && typeof data === 'object') {
    if (typeof data.code === 'string') {
      result.code = data.code;
      result.hint = CODE_HINTS[data.code] || null;
    }

    const general = [...flatten(data.detail), ...flatten(data.non_field_errors)];
    const fieldErrors = {};
    for (const [key, val] of Object.entries(data)) {
      if (key === 'detail' || key === 'code' || key === 'non_field_errors' || key === 'messages') continue;
      const msgs = flatten(val);
      if (msgs.length) fieldErrors[key] = msgs.join(' ');
    }
    result.fieldErrors = fieldErrors;

    if (general.length) {
      result.message = general.join(' ');
    } else if (Object.keys(fieldErrors).length) {
      const [firstKey, firstMsg] = Object.entries(fieldErrors)[0];
      result.message = firstKey ? `${firstKey}: ${firstMsg}` : firstMsg;
    } else {
      result.message = statusFallback(status, fallback);
    }
    if (result.code === 'no_active_account') result.message = loginFailedMessage();
    // Backend matnidagi texnik iboralar ("is_active=false") foydalanuvchiga ko'rsatilmaydi.
    result.message = result.message.replace(/\s*\(is_active=false\)/g, '');
    return result;
  }

  result.message = statusFallback(status, fallback);
  return result;
}

function statusFallback(status, fallback) {
  switch (status) {
    case 401:
      return translate('errors.sessionExpired');
    case 403:
      return translate('errors.forbidden');
    case 404:
      return translate('errors.notFound');
    case 429:
      return throttleError();
    default:
      return fallback;
  }
}

/** Faqat insoniy xabar matni. */
export function extractApiError(error, fallback = genericError()) {
  return parseApiError(error, fallback).message;
}

/** Backend xabari + (bo'lsa) kod bo'yicha maslahat — dialog/banner uchun bitta matn. */
export function errorWithHint(error, fallback = genericError()) {
  const parsed = parseApiError(error, fallback);
  return parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message;
}
