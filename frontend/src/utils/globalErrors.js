import { reloadOnceForChunkError } from './chunkReload';

/**
 * window 'error' va 'unhandledrejection' — FAQAT log (foydalanuvchiga toast yo'q: shovqin bo'lmasin).
 * Vite `vite:preloadError` (lazy chunk yuklanmadi) — bir marta avtomatik reload (cheksiz sikl yo'q).
 * @returns {() => void} tinglovchilarni olib tashlash
 */
export function installGlobalErrorHandlers(target = window) {
  const onError = (e) => {
    console.error('[BM] Ushlanmagan xato:', e.error || e.message);
  };
  const onRejection = (e) => {
    console.error('[BM] Ushlanmagan promise rad etildi:', e.reason);
  };
  const onPreload = (e) => {
    if (reloadOnceForChunkError()) e.preventDefault();
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  target.addEventListener('vite:preloadError', onPreload);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
    target.removeEventListener('vite:preloadError', onPreload);
  };
}
