import { formatDate } from './formatDate';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Nisbiy vaqt: "hozirgina" (< 1 daqiqa), "5 daqiqa oldin", "3 soat oldin", "2 kun oldin"; 7 kundan eskisi — sana (DD.MM.YYYY).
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
  if (diff < MINUTE) return 'hozirgina';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} daqiqa oldin`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} soat oldin`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} kun oldin`;
  return formatDate(new Date(ms));
}
