import { getLanguage, lazyLabels, translate } from '../i18n/core';
import { formatDate } from './formatDate';
import { formatSeconds } from './labels';

// O'quvchi natijalari (Bosqich 6b) uchun toza yordamchilar.

/** Backend (`/results/my/`) bir so'rovda ko'pi bilan shuncha qator beradi (max_page_size). */
export const OVERVIEW_LIMIT = 200;
/** Progress grafigida ko'rsatiladigan eng ko'p nuqta (so'nggi urinishlar). */
export const CHART_MAX_POINTS = 50;

export const RESULT_ORDERINGS = Object.freeze(['-finished_at', 'finished_at', '-percentage', 'percentage', '-score', 'score']);
export const DEFAULT_RESULT_ORDERING = '-finished_at';

/** URL'dan kelgan tartib qiymatini tekshiradi (noma'lum bo'lsa standart). */
export function safeOrdering(value) {
  return RESULT_ORDERINGS.includes(value) ? value : DEFAULT_RESULT_ORDERING;
}

/** `?test=` faqat musbat butun son bo'lsa yaroqli (aks holda backend 400 beradi). */
export function safeTestId(value) {
  return /^[1-9]\d{0,17}$/.test(String(value ?? '')) ? String(value) : '';
}

/**
 * Ro'yxat qatori uchun javoblar holati (`/results/my/`):
 *  - 'locked'     — to'g'ri javoblar hozircha yopiq (answers_locked);
 *  - 'open'       — ochiq (correct_answers soni keldi);
 *  - 'score_only' — o'qituvchi faqat ballni ko'rsatishni tanlagan.
 */
export function answersState(row) {
  if (row?.answers_locked) return 'locked';
  if (row?.correct_answers != null) return 'open';
  return 'score_only';
}

// Yorliqlar tarjima kalitlaridan (results.answersState.*), o'qilganda joriy tilda.
export const ANSWERS_STATE_LABELS = lazyLabels('results.answersState', ['locked', 'open', 'score_only']);

/** Ro'yxat: [{ test, test_title }] — takrorlarsiz, nomi bo'yicha tartiblangan (filtr varianti uchun). */
export function testOptionsFrom(results) {
  const map = new Map();
  for (const r of results || []) if (r.test != null && !map.has(r.test)) map.set(r.test, r.test_title || `Test #${r.test}`);
  return [...map.entries()].map(([test, test_title]) => ({ test, test_title })).sort((a, b) => a.test_title.localeCompare(b.test_title, getLanguage()));
}

/** Yig'ma ko'rsatkichlar: { attempts, average, best } (average/best bo'sh ro'yxatda null). `count` — serverdagi jami son. */
export function summarize(results, count) {
  const list = results || [];
  if (!list.length) return { attempts: count ?? 0, average: null, best: null };
  const percents = list.map((r) => Number(r.percentage) || 0);
  const average = percents.reduce((a, b) => a + b, 0) / list.length;
  let best = list[0];
  for (const r of list) if ((Number(r.percentage) || 0) > (Number(best.percentage) || 0)) best = r;
  return { attempts: count ?? list.length, average, best };
}

const byTime = (a, b) => {
  const ta = Date.parse(a.finished_at) || 0;
  const tb = Date.parse(b.finished_at) || 0;
  return ta - tb || a.id - b.id;
};

/**
 * Progress nuqtalari: vaqt bo'yicha o'sish tartibida, oxirgi `max` tasi.
 * @returns {{ points: Array, truncated: boolean, total: number }}
 */
export function progressPoints(results, max = CHART_MAX_POINTS) {
  const sorted = [...(results || [])].sort(byTime);
  const sliced = sorted.length > max ? sorted.slice(sorted.length - max) : sorted;
  // Hammasi bir kunda bo'lsa o'qdagi yorliq soat:daqiqa (aks holda "18.10" takrorlanaverardi).
  const sameDay = new Set(sliced.map((r) => formatDate(r.finished_at))).size <= 1;
  const points = sliced.map((r) => ({
    id: r.id,
    name: sameDay ? formatDate(r.finished_at, { withTime: true }).slice(11) : formatDate(r.finished_at).slice(0, 5), // HH:MM yoki DD.MM
    date: formatDate(r.finished_at, { withTime: true }),
    percentage: Math.round((Number(r.percentage) || 0) * 10) / 10,
    test: r.test_title,
    attempt: r.attempt_number,
  }));
  return { points, truncated: sorted.length > max, total: sorted.length };
}

/** Grafik uchun ekran o'quvchi xulosasi (barcha qiymatlar matn ko'rinishida). */
export function progressSummary(points) {
  if (!points.length) return translate('results.chart.noData');
  const items = points.map((p) => `${p.date}, ${p.test}, ${translate('results.attemptNo', { n: p.attempt })}: ${p.percentage}%`).join('; ');
  return translate('results.chart.summary', { count: points.length, items });
}

/**
 * Qulflangan natija uchun urinishlar holati. `test` — GET /tests/{id}/ (student: faqat faol test; my_attempts_count,
 * max_attempts). Ma'lumot yo'q bo'lsa `known: false` (taxmin qilinmaydi).
 */
export function lockInfo(test) {
  if (!test || test.max_attempts == null || test.my_attempts_count == null) return { known: false };
  const max = Number(test.max_attempts) || 0;
  const used = Number(test.my_attempts_count) || 0;
  if (max === 0) return { known: true, unlimited: true, used, max, remaining: null, exhausted: false };
  return { known: true, unlimited: false, used, max, remaining: Math.max(0, max - used), exhausted: used >= max };
}

/** Urinishlar ro'yxati (bir test) -> attempt_number bo'yicha tartib + oldingi/keyingi. */
export function neighbours(list, currentId) {
  const sorted = [...(list || [])].sort((a, b) => a.attempt_number - b.attempt_number || a.id - b.id);
  const index = sorted.findIndex((r) => String(r.id) === String(currentId));
  if (index === -1) return { total: sorted.length, index: -1, prev: null, next: null, sorted };
  return { total: sorted.length, index, prev: sorted[index - 1] ?? null, next: sorted[index + 1] ?? null, sorted };
}

/** Reyting qatori uchun aria-label ("1-o'rin"). */
export function rankLabel(rank) {
  return translate('results.rank.place', { n: rank });
}

/** Reyting vaqti: null -> "—". */
export const formatRankTime = formatSeconds;
