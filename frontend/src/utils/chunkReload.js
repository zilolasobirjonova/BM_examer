// Deploy'dan keyin eski sahifa o'chirilgan chunk'ni so'rashi mumkin ("Failed to fetch dynamically imported module").
// Yechim: bir marta avtomatik reload; cheksiz sikl YO'Q (sessionStorage bayrog'i + vaqt oynasi).

const CHUNK_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk [\w-]+ failed/i,
  /Unable to preload CSS/i,
];

export const RELOAD_FLAG = 'bm:chunk-reload-at';
// Bayroq shuncha vaqtdan keyin eskirgan hisoblanadi (keyingi deploy'da yana bir marta avto-reload bo'lishi mumkin).
export const RELOAD_WINDOW_MS = 60_000;

export function isChunkLoadError(error) {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  const message = typeof error === 'string' ? error : error.message;
  return typeof message === 'string' && CHUNK_PATTERNS.some((re) => re.test(message));
}

function readFlag() {
  try {
    return Number(sessionStorage.getItem(RELOAD_FLAG)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Chunk xatosida bir marta sahifani yangilaydi. Bayroq yaqinda (oynada) qo'yilgan bo'lsa — reload QILMAYDI.
 * sessionStorage ishlamasa (xususiy rejim) — xavfsizlik uchun reload qilinMAYDI (sikl xavfi).
 * @returns {boolean} reload boshlandimi
 */
export function reloadOnceForChunkError(now = Date.now()) {
  const last = readFlag();
  if (last && now - last < RELOAD_WINDOW_MS) return false;
  try {
    sessionStorage.setItem(RELOAD_FLAG, String(now));
    if (sessionStorage.getItem(RELOAD_FLAG) !== String(now)) return false;
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
