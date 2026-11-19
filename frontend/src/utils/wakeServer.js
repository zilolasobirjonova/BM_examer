import { API_URL } from '../api/client';

// Bepul hostingda (masalan Render free) server ~15 daqiqa trafiksiz qolsa uxlaydi va birinchi so'rov ~50 s kutadi.
// Sahifa ochilishi bilan serverni "uyg'otamiz": foydalanuvchi login/ro'yxatdan o'tishni bosguncha server tayyor bo'ladi.
// Lokal (localhost/127.0.0.1) da hech narsa qilmaydi; xatolar jim yutiladi (ilovaga ta'siri yo'q).
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;

export function wakeServer(apiUrl = API_URL, fetchImpl = globalThis.fetch) {
  try {
    const url = new URL(apiUrl);
    if (LOCAL_HOST.test(url.hostname) || typeof fetchImpl !== 'function') return;
    const healthz = `${url.origin}/healthz`;
    fetchImpl(healthz, { mode: 'no-cors', cache: 'no-store', credentials: 'omit' }).catch(() => undefined);
  } catch {
    /* API_URL yaroqsiz bo'lsa ham ilova ochilaveradi */
  }
}
