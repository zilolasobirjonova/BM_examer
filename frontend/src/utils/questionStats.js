// Savollar tahlili yordamchilari (Bosqich 10b). Backend ordering: `error_rate` | `-error_rate` | `order` (`-order` YO'Q).
export const DEFAULT_ORDERING = '-error_rate';
export const ORDERING_OPTIONS = Object.freeze([
  { value: '-error_rate', label: 'Eng qiyin avval' },
  { value: 'error_rate', label: 'Eng oson avval' },
  { value: 'order', label: 'Savol raqami (1 dan)' },
  { value: '-order', label: 'Savol raqami (oxiridan)' },
]);
const VALID = new Set(ORDERING_OPTIONS.map((o) => o.value));

// URL'dagi yaroqsiz qiymat (qo'lda tahrir) — standartga qaytadi (backend 400 invalid_ordering bermasligi uchun).
export const normalizeOrdering = (value) => (VALID.has(value) ? value : DEFAULT_ORDERING);
// Backend'ga yuboriladigan qiymat: `-order` -> `order` (mijozda teskari qilinadi).
export const apiOrderingOf = (ordering) => (ordering === '-order' ? 'order' : ordering);
export const orderQuestions = (questions, ordering) => (ordering === '-order' ? [...questions].reverse() : questions);

// Ustun rangi (CSS o'zgaruvchilar: dark/light avtomatik). Ma'no baribir matn (qiymat yozuvi, jadval) bilan beriladi.
export const DIFFICULTY_FILL = Object.freeze({
  hard: 'var(--chart-5)',
  medium: 'var(--chart-4)',
  easy: 'var(--chart-3)',
  none: 'var(--chart-2)',
});

export const questionLabel = (q) => q.order;
export const formatPoints = (v) => `${Math.round(Number(v ?? 0) * 100) / 100}`;
