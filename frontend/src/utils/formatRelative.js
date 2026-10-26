import { translate } from '../i18n/core';
import { formatDate } from './formatDate';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Nisbiy vaqt: "hozirgina" (< 1 daqiqa), "5 daqiqa oldin", "3 soat oldin", "2 kun oldin"; 7 kundan eskisi — sana (formatDate).
 * Matnlar tarjima kalitlaridan (ruscha ko'plik to'g'ri: 1 минуту / 2 минуты / 5 минут назад).
 *
 * Vaqt zonasi xatosiz: server ISO-8601 (UTC yoki ofset bilan) qaytaradi, `Date.parse` uni mutlaq millisekundga
 * aylantiradi va `now` bilan solishtiriladi (mahalliy zona hisobga kirmaydi). Mijoz soati serverdan OLDIN yurib
 * "kelajakdagi" vaqt chiqsa — manfiy farq 0 ga tenglanadi ("hozirgina"), "-3 daqiqa oldin" chiqmaydi.
 * Noto'g'ri qiymat uchun bo'sh satr.
 *
 * @param {string|number|Date} value
 * @param {number} [now]  test uchun
 */
export function formatRelative(value, now = Date.now()) {
  if (value == null || value === '') return '';
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  if (Number.isNaN(ms)) return '';
  const diff = Math.max(0, now - ms);
  if (diff < MINUTE) return translate('format.relative.justNow');
  if (diff < HOUR) return translate('format.relative.minutesAgo', { count: Math.floor(diff / MINUTE) });
  if (diff < DAY) return translate('format.relative.hoursAgo', { count: Math.floor(diff / HOUR) });
  if (diff < 7 * DAY) return translate('format.relative.daysAgo', { count: Math.floor(diff / DAY) });
  return formatDate(new Date(ms));
}
