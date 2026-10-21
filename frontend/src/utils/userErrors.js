import { parseApiError } from './extractApiError';

/** Parolni tiklash xatosi: 404 (teacher uchun begona/mavjud bo'lmagan o'quvchi) — aniq matn; qolganlari backend xabari + maslahat. */
export function resetErrorMessage(err) {
  const p = parseApiError(err);
  if (p.status === 404) return "Foydalanuvchi topilmadi yoki u sizning sinfingizga tegishli emas. Sahifani yangilab ko'ring.";
  return p.hint ? `${p.message} ${p.hint}` : p.message;
}

const USERNAME_RE = /^[A-Za-z0-9._-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Yangi foydalanuvchi formasi (admin) mijoz tekshiruvi. Backend: username 3-30 belgi, lotin harf/raqam/`.`/`_`/`-`. */
export function validateNewUser(values) {
  const errors = {};
  const username = values.username.trim();
  if (!username) errors.username = 'Login kiritilishi shart.';
  else if (username.length < 3 || username.length > 30) errors.username = "Login 3 tadan 30 tagacha belgidan iborat bo'lishi kerak.";
  else if (!USERNAME_RE.test(username)) errors.username = "Login faqat lotin harflari, raqamlar va . _ - belgilaridan iborat bo'lishi kerak.";
  const email = values.email.trim();
  if (email && !EMAIL_RE.test(email)) errors.email = "Email noto'g'ri formatda.";
  return errors;
}
