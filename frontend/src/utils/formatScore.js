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
  if (!text) return { value: null, error: 'Ballni kiriting.' };
  if (!/^\d*\.?\d+$/.test(text) && !/^\d+\.$/.test(text)) return { value: null, error: "Ball son bo'lishi kerak (masalan: 1, 0,9 yoki 2.5)." };
  const decimals = (text.split('.')[1] || '').length;
  if (decimals > POINTS_DECIMALS) return { value: null, error: `Ballda ko'pi bilan ${POINTS_DECIMALS} ta kasr belgi bo'lishi mumkin (masalan: 0,9).` };
  const value = Number(text);
  if (value < POINTS_MIN || value > POINTS_MAX) return { value: null, error: `Ball ${formatPoints(POINTS_MIN)} dan ${POINTS_MAX} gacha bo'lishi kerak.` };
  return { value, error: '' };
}
