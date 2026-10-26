import { translate } from '../i18n/core';

// Ball (kasr bo'lishi mumkin: 0.9, 1.5, 2.6) formatlash va tekshirish — saytda YAGONA joy.
// Ko'rsatishda o'nlik ajratgich NUQTA (mavjud foiz formati "83.3%" bilan izchil); kiritishda vergul ham qabul qilinadi.
// Float shovqini (0.30000000000000004) ko'rinmasligi uchun 2 kasr belgigacha yaxlitlanadi.

export const POINTS_MIN = 0.1;
export const POINTS_MAX = 100;
export const POINTS_DECIMALS = 2;

/** 0.9 -> "0.9", 50 -> "50", 0.1+0.2 -> "0.3", 37.6 -> "37.6", yaroqsiz -> "—" */
export function formatPoints(value) {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Ball + birlik (tilga mos, ko'plik bilan): (37.6, 50) -> "37.6 / 50 ball" | "37.6 / 50 баллов" | "37.6 / 50 points".
 * Birlik so'zi maxsimal ballga (maxrajga) moslanadi. O'nlik ajratgich HAR UCH TILDA nuqta (formatPoints).
 */
export function scoreLabel(score, max) {
  const n = Number(max);
  return `${formatScore(score, max)} ${translate('common.points.unit', { count: Number.isFinite(n) ? n : 0 })}`;
}

/** 1.5 -> "1.5 ball" | "1.5 балла" | "1.5 points" (birlik ko'plik bilan). */
export function pointsLabel(value) {
  const n = Number(value);
  return `${formatPoints(value)} ${translate('common.points.unit', { count: Number.isFinite(n) ? n : 0 })}`;
}

/** (37.6, 50) -> "37.6 / 50"; max yo'q bo'lsa faqat ball. */
export function formatScore(score, max) {
  if (max == null) return formatPoints(score);
  return `${formatPoints(score)} / ${formatPoints(max)}`;
}

/** Ballar yig'indisi: yuzliklarga (x100) o'tkazib yig'iladi, shuning uchun float xatosi bo'lmaydi. */
export function sumPoints(values) {
  let cents = 0;
  for (const v of values || []) {
    const n = Number(v);
    if (Number.isFinite(n)) cents += Math.round(n * 100);
  }
  return cents / 100;
}

/**
 * Foydalanuvchi kiritgan ball matnini tekshiradi ("0,9" va "0.9" bir xil).
 * @returns {{ value: number|null, error: string }}
 */
export function parsePoints(input) {
  const text = String(input ?? '').trim().replace(',', '.');
  if (!text) return { value: null, error: translate('common.points.required') };
  if (!/^\d*\.?\d+$/.test(text) && !/^\d+\.$/.test(text)) return { value: null, error: translate('common.points.notNumber') };
  const decimals = (text.split('.')[1] || '').length;
  if (decimals > POINTS_DECIMALS) return { value: null, error: translate('common.points.tooManyDecimals', { max: POINTS_DECIMALS }) };
  const value = Number(text);
  if (value < POINTS_MIN || value > POINTS_MAX) return { value: null, error: translate('common.points.range', { min: formatPoints(POINTS_MIN), max: POINTS_MAX }) };
  return { value, error: '' };
}
