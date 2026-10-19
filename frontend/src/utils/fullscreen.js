// To'liq ekran (Fullscreen API) yordamchilari. Barcha funksiyalar xavfsiz: API yo'q / rad etilgan holatda tashlamaydi.

/** Brauzer to'liq ekran so'rovini QO'LLAB-QUVVATLAYDIMI (iPhone Safari'da `fullscreenEnabled` false). */
export function isFullscreenSupported() {
  if (typeof document === 'undefined') return false;
  return document.fullscreenEnabled === true && typeof document.documentElement?.requestFullscreen === 'function';
}

export function isFullscreenActive() {
  return typeof document !== 'undefined' && Boolean(document.fullscreenElement);
}

/**
 * Sahifani to'liq ekranga o'tkazadi. FOYDALANUVCHI AMALI (click) ichida SINXRON chaqirilishi kerak — `await` dan OLDIN,
 * aks holda brauzer rad etadi. Promise hech qachon reject bo'lmaydi: qo'llab-quvvatlanmasa/rad etilsa `false`.
 * @returns {Promise<boolean>}
 */
export function requestFullscreen() {
  if (!isFullscreenSupported()) return Promise.resolve(false);
  try {
    const result = document.documentElement.requestFullscreen();
    return Promise.resolve(result).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

/** To'liq ekrandan chiqadi (faqat ichida bo'lsa). Hech qachon reject bo'lmaydi. */
export function exitFullscreen() {
  if (!isFullscreenActive() || typeof document.exitFullscreen !== 'function') return Promise.resolve();
  try {
    return Promise.resolve(document.exitFullscreen()).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}
