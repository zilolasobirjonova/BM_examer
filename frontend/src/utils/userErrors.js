import { translate } from '../i18n/core';
import { parseApiError } from './extractApiError';

/** Parolni tiklash xatosi: 404 (teacher uchun begona/mavjud bo'lmagan o'quvchi) — aniq matn; qolganlari backend xabari + maslahat. */
export function resetErrorMessage(err) {
  const p = parseApiError(err);
  if (p.status === 404) return translate('users.reset.notFound');
  return p.hint ? `${p.message} ${p.hint}` : p.message;
}

const USERNAME_RE = /^[A-Za-z0-9._-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Yangi foydalanuvchi formasi (admin) mijoz tekshiruvi. Backend: username 3-30 belgi, lotin harf/raqam/`.`/`_`/`-`. */
export function validateNewUser(values) {
  const errors = {};
  const username = values.username.trim();
  if (!username) errors.username = translate('users.validate.loginRequired');
  else if (username.length < 3 || username.length > 30) errors.username = translate('users.validate.loginLength');
  else if (!USERNAME_RE.test(username)) errors.username = translate('users.validate.loginChars');
  const email = values.email.trim();
  if (email && !EMAIL_RE.test(email)) errors.email = translate('users.validate.emailInvalid');
  return errors;
}
