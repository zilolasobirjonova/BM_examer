// Brauzer sessiyasidagi (sessionStorage) urinish holati. Server — haqiqat manbai; bu yerda faqat:
//  1) "faol urinish" belgisi: /student/take/:id sahifasi tasodifan (orqaga tugmasi, eski havola) yangi urinish
//     boshlab yubormasligi uchun faqat "Boshlash" bosilgandan keyin (yoki yangilashda) start chaqiriladi;
//  2) serverga hali yetib bormagan (saqlanmagan) javoblarning nusxasi — sahifa yangilanganda yo'qolmasin;
//  3) "keyinroq ko'raman" belgilari (faqat mijozda).
// Storage mavjud bo'lmasa (private rejim, kvota) hammasi jim o'tkazib yuboriladi: ilova xotirasiz ham ishlaydi.

const PREFIX = 'bm:attempt:';
const activeKey = (testId) => `${PREFIX}active:${testId}`;
const pendingKey = (attemptId) => `${PREFIX}pending:${attemptId}`;
const flagsKey = (attemptId) => `${PREFIX}flags:${attemptId}`;

function read(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* kvota/private rejim — e'tiborsiz */
  }
}

function remove(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** { attemptId, expiresAtClientMs } yoki null. `expiresAtClientMs` — mijoz soatida taxminiy tugash vaqti. */
export function getActiveAttempt(testId) {
  const v = read(activeKey(testId));
  return v && Number.isInteger(v.attemptId) ? v : null;
}
export const setActiveAttempt = (testId, record) => write(activeKey(testId), record);
export const clearActiveAttempt = (testId) => remove(activeKey(testId));

/** Saqlanmagan javoblar: { [questionId]: number[] | string } (bo'sh massiv = javobni o'chirish hali yuborilmagan; string = qisqa javob matni). */
export function loadPending(attemptId) {
  const v = read(pendingKey(attemptId));
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out = {};
  for (const [k, ids] of Object.entries(v)) {
    // massiv (variant id'lari) yoki matn (qisqa javob)
    if (typeof ids === 'string' || (Array.isArray(ids) && ids.every((n) => Number.isInteger(n)))) out[k] = ids;
  }
  return out;
}
export function savePending(attemptId, pending) {
  if (Object.keys(pending).length === 0) remove(pendingKey(attemptId));
  else write(pendingKey(attemptId), pending);
}

export function loadFlags(attemptId) {
  const v = read(flagsKey(attemptId));
  return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : [];
}
export function saveFlags(attemptId, ids) {
  if (!ids.length) remove(flagsKey(attemptId));
  else write(flagsKey(attemptId), ids);
}

/** Urinish tugagach barcha mahalliy izlarni tozalaydi. */
export function clearAttempt(testId, attemptId) {
  clearActiveAttempt(testId);
  if (attemptId != null) {
    remove(pendingKey(attemptId));
    remove(flagsKey(attemptId));
  }
}

// --- Xotiradagi (sahifa yangilanganda YO'QOLADIGAN) uzatma: "Boshlash" bosilganda start javobi take sahifasiga beriladi,
// shunda ikkinchi start so'rovi kerak bo'lmaydi. Yangilashda xotira bo'sh -> take sahifasi o'zi start (resume) qiladi.
const handoff = new Map();
export const putHandoff = (testId, payload) => handoff.set(String(testId), payload);
export const peekHandoff = (testId) => handoff.get(String(testId)) || null;
export const dropHandoff = (testId) => handoff.delete(String(testId));
