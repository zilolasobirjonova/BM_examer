import { ROUTE_PATTERNS, loaders } from './routeLoaders';

// Allaqachon so'ralgan (yoki yuklanayotgan) loader'lar: har chunk uchun faqat BIR marta import() chaqiriladi.
const requested = new Set();

/** Yo'l (query/hash'siz yoki bilan) -> loader nomi yoki null. */
export function loaderNameFor(path) {
  if (typeof path !== 'string') return null;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const hit = ROUTE_PATTERNS.find(([re]) => re.test(clean));
  return hit ? hit[1] : null;
}

/**
 * Marshrut chunk'ini oldindan yuklaydi (hover/focus yoki bo'sh vaqtda). Xatoni YUTADI: bu faqat tezlashtirish,
 * haqiqiy navigatsiya `lazy()` orqali baribir yuklaydi va o'z xato chegarasiga ega. Muvaffaqiyatsiz bo'lsa keyingi
 * urinishga ruxsat beriladi (masalan, tarmoq vaqtincha uzilgan edi).
 * @returns {boolean} import boshlandimi
 */
export function prefetchRoute(path) {
  const name = loaderNameFor(path);
  if (!name || requested.has(name)) return false;
  requested.add(name);
  try {
    Promise.resolve(loaders[name]()).catch(() => requested.delete(name)); // oldindan yuklash xatosi ataylab jim
  } catch {
    requested.delete(name); // sinxron xato ham ataylab jim
  }
  return true;
}

/** Brauzer bo'sh turganda (requestIdleCallback; yo'q bo'lsa setTimeout) oldindan yuklaydi. Bekor qilish funksiyasini qaytaradi. */
export function prefetchRouteIdle(path, { timeout = 2000 } = {}) {
  if (!loaderNameFor(path)) return () => {};
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => prefetchRoute(path), { timeout });
    return () => window.cancelIdleCallback?.(id);
  }
  const id = setTimeout(() => prefetchRoute(path), 300);
  return () => clearTimeout(id);
}

/** Faqat testlar uchun. */
export function __resetPrefetchForTests() {
  requested.clear();
}
