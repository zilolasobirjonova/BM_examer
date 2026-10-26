// Test kodi: "BM-" + 6 ta belgi (A-Z, 0-9), masalan BM-A1B2C3. Backend qidiruvi katta-kichik harfga sezgir emas.
import { translate } from '../i18n/core';

export const CODE_PREFIX = 'BM-';
export const CODE_BODY_LENGTH = 6;

/**
 * Foydalanuvchi kiritganini kod "tanasiga" (prefikssiz 6 belgigacha) keltiradi: katta harf, probel/chiziqcha va
 * boshqa belgilar tozalanadi. To'liq kod (BM-A1B2C3, "bm a1b2c3") joylashtirilsa "BM" prefiksi olib tashlanadi.
 * Qoida: tozalangan matn 6 belgidan uzun va "BM" bilan boshlansa — prefiks deb olinadi (kod tanasi o'zi "BM…" bilan
 * boshlanishi mumkin, shuning uchun 6 belgigacha prefiks deb taxmin qilinmaydi).
 */
export function normalizeCodeBody(input) {
  let clean = String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length > CODE_BODY_LENGTH && clean.startsWith('BM')) clean = clean.slice(2);
  return clean.slice(0, CODE_BODY_LENGTH);
}

export const bodyToCode = (body) => `${CODE_PREFIX}${body}`;

/** Tana to'liq (6 belgi)mi. */
export const isCompleteCodeBody = (body) => /^[A-Z0-9]{6}$/.test(body);

/**
 * Validatsiya xabari (bo'sh bo'lsa — yaroqli). `body` — normalizeCodeBody natijasi.
 */
export function validateCodeBody(body) {
  if (!body) return translate('exam.code.required');
  if (!isCompleteCodeBody(body)) return translate('exam.code.incomplete', { length: CODE_BODY_LENGTH, example: `${CODE_PREFIX}A1B2C3`, current: body.length });
  return '';
}
