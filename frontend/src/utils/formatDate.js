const PLACEHOLDER = '—';

function toDate(value) {
  if (value == null || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** DD.MM.YYYY (withTime bo'lsa HH:MM). Noto'g'ri qiymat uchun "—". Mahalliy vaqt zonasida. */
export function formatDate(value, { withTime = false } = {}) {
  const d = toDate(value);
  if (!d) return PLACEHOLDER;
  const date = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}

/** Soniyalarni "MM:SS" yoki "H:MM:SS" ko'rinishiga o'tkazadi (manfiy -> 0). */
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
