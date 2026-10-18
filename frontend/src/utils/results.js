import { errorWithHint, parseApiError } from './extractApiError';

// Natijalar bilan ishlash yordamchilari (teacher panel).

/** Eng ko'p nechta urinish bo'lganda ball taqsimoti mijozda hisoblanadi (backend page_size chegarasi 200). */
export const DISTRIBUTION_LIMIT = 200;

export const BUCKET_NAMES = Object.freeze(['0-20', '20-40', '40-60', '60-80', '80-100']);

/** Foiz -> oraliq indeksi (backend `/results/stats/` bilan bir xil: <20, 20..<40, ..., >=80; 100 oxirgisiga kiradi). */
export function bucketIndex(percentage) {
  const p = Number(percentage);
  if (!Number.isFinite(p) || p < 20) return 0;
  if (p < 40) return 1;
  if (p < 60) return 2;
  if (p < 80) return 3;
  return 4;
}

/** Urinishlar ro'yxati -> [{ name: '0-20%', value }] (5 ta oraliq). */
export function scoreDistribution(attempts) {
  const counts = [0, 0, 0, 0, 0];
  for (const a of attempts || []) counts[bucketIndex(a.percentage)] += 1;
  return BUCKET_NAMES.map((name, i) => ({ name: `${name}%`, value: counts[i] }));
}

/** 12 -> "12", 12.5 -> "12.5", 7.333333 -> "7.33" */
export function formatScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return String(Math.round(n * 100) / 100);
}

/** Urinish yo'q (0) bo'lsa summary foizlari ma'noga ega emas -> "—". */
export function percentOrDash(value, attempts) {
  return attempts > 0 ? `${Math.round(Number(value) * 10) / 10}%` : '—';
}

/** Foiz bo'yicha rang tonusi (faqat bezak; ma'no raqam bilan beriladi). */
export function percentTone(percentage) {
  const p = Number(percentage);
  if (p >= 80) return 'success';
  if (p >= 50) return 'info';
  if (p >= 30) return 'warning';
  return 'danger';
}

/** Eksport xatosi: 404 (test yo'q / boshqaniki), 429 va boshqalar uchun o'zbekcha xabar. */
export function exportErrorMessage(err) {
  const parsed = parseApiError(err);
  if (parsed.status === 404) return 'Test topilmadi yoki u sizga tegishli emas.';
  return errorWithHint(err);
}
