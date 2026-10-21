// Brauzer profili uchun DOIMIY tasodifiy qurilma identifikatori (`X-Device-Id`). Backend "bitta urinish — bitta qurilma"
// qoidasi uchun ishlatadi: boshqa qurilmadan start qilinsa, eskisi bloklanadi (409 attempt_taken_over).
// localStorage (tablar o'rtasida umumiy: bir brauzerning ikki tabi — BIR qurilma). Storage ishlamasa (private rejim,
// kvota, bloklangan) — xotirada saqlanadi: sahifa yangilanguncha bir xil, shundan keyin yangi "qurilma" deb hisoblanadi.
// Format backend bilan mos: 1-64 belgi [A-Za-z0-9._:-].

export const DEVICE_ID_KEY = 'bm:device-id';
export const DEVICE_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/;

let memoryId = null;

function generate() {
  try {
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    if (c && typeof c.getRandomValues === 'function') {
      const bytes = c.getRandomValues(new Uint8Array(16));
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* pastga: Math.random */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
}

/** Joriy qurilma ID'si (yo'q bo'lsa yaratiladi va saqlanadi). Hech qachon xato otmaydi. */
export function getDeviceId() {
  try {
    const stored = localStorage.getItem(DEVICE_ID_KEY);
    if (stored && DEVICE_ID_RE.test(stored)) return stored;
  } catch {
    /* storage o'qilmadi */
  }
  if (memoryId && DEVICE_ID_RE.test(memoryId)) {
    return memoryId; // storage yo'q: xotiradagi qiymat
  }
  const fresh = generate();
  memoryId = fresh;
  try {
    localStorage.setItem(DEVICE_ID_KEY, fresh);
  } catch {
    /* faqat xotirada */
  }
  return fresh;
}

/** Faqat testlar uchun: xotiradagi keshni tozalaydi. */
export function resetDeviceIdForTests() {
  memoryId = null;
}
