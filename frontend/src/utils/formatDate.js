import { INTL_LOCALES, getLanguage } from '../i18n/core';

const PLACEHOLDER = '—';

function toDate(value) {
  if (value == null || value === '') return null;
  // Faqat sana ("2026-10-29") UTC emas, mahalliy kun sifatida o'qiladi (manfiy zonalarda kun siljimasligi uchun).
  const dateOnly = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  const d = dateOnly ? new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]) : value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

// Sana ajratgichi: uz/ru — nuqta (DD.MM.YYYY), en — chiziq (DD/MM/YYYY). Tartib har uch tilda kun-oy-yil.
const DATE_SEPARATOR = { uz: '.', ru: '.', en: '/' };
const formatters = {};

function parts(d, lang) {
  if (!formatters[lang]) {
    formatters[lang] = new Intl.DateTimeFormat(INTL_LOCALES[lang], {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  }
  const out = {};
  for (const p of formatters[lang].formatToParts(d)) out[p.type] = p.value;
  return out;
}

/**
 * Tilga mos sana: uz/ru "DD.MM.YYYY", en "DD/MM/YYYY" (withTime bo'lsa + " HH:MM", 24 soatlik). Noto'g'ri qiymat uchun "—".
 * Foydalanuvchining MAHALLIY vaqt zonasida (Intl standart; timeZone berilmaydi).
 */
export function formatDate(value, { withTime = false, lang = getLanguage() } = {}) {
  const d = toDate(value);
  if (!d) return PLACEHOLDER;
  const p = parts(d, lang);
  const sep = DATE_SEPARATOR[lang] || '.';
  const date = [p.day, p.month, p.year].join(sep);
  return withTime ? `${date} ${p.hour}:${p.minute}` : date;
}

/** Mahalliy kun "YYYY-MM-DD" ko'rinishida (fayl nomlari uchun; toISOString UTC kunini beradi — Toshkentda 00:00–05:00 oralig'ida kecha chiqardi). */
export function localIsoDate(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDateTime(value, options) {
  return formatDate(value, { ...options, withTime: true });
}

/** Tilga mos son (ming ajratgich va o'nlik belgisi). Ball (formatPoints) uchun ISHLATILMAYDI: u doim nuqta. */
export function formatNumber(value, options, lang = getLanguage()) {
  const n = Number(value);
  if (value == null || value === '' || !Number.isFinite(n)) return PLACEHOLDER;
  return new Intl.NumberFormat(INTL_LOCALES[lang], options).format(n);
}

/** Soniyalarni "MM:SS" yoki "H:MM:SS" ko'rinishiga o'tkazadi (manfiy -> 0). */
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
