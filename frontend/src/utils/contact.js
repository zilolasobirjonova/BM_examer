// Aloqa ma'lumotlari: FAQAT build-time env o'zgaruvchilaridan (VITE_CONTACT_TELEGRAM / _EMAIL / _PHONE). Hech qanday standart (soxta)
// kontakt yo'q: o'zgaruvchi berilmasa yoki yaroqsiz bo'lsa o'sha kanal ko'rsatilmaydi (hech narsa chiqmasa blok butunlay yashirinadi).
// Qiymatlar havolaga (href) tushgani uchun qat'iy tekshiriladi: `javascript:` va boshqa sxemalar o'tmaydi.

const TG_USER = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const PHONE = /^\+?[\d\s()-]{7,20}$/;

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** "@name", "name", "t.me/name", "https://t.me/name" -> {label:'@name', href:'https://t.me/name'} yoki null. */
export function parseTelegram(value) {
  let v = clean(value);
  if (!v) return null;
  v = v.replace(/^https?:\/\//i, '').replace(/^(www\.)?(t\.me|telegram\.me)\//i, '').replace(/^@/, '').replace(/\/+$/, '');
  if (!TG_USER.test(v)) return null;
  return { label: `@${v}`, href: `https://t.me/${v}` };
}

export function parseEmail(value) {
  const v = clean(value);
  if (!v || !EMAIL.test(v)) return null;
  return { label: v, href: `mailto:${v}` };
}

export function parsePhone(value) {
  const v = clean(value);
  if (!v || !PHONE.test(v) || !/\d{7,}/.test(v.replace(/\D/g, ''))) return null;
  const digits = v.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return { label: v, href: `tel:${digits}` };
}

/** @returns {{telegram: object|null, email: object|null, phone: object|null, any: boolean}} */
export function getContacts(env = import.meta.env) {
  const telegram = parseTelegram(env?.VITE_CONTACT_TELEGRAM);
  const email = parseEmail(env?.VITE_CONTACT_EMAIL);
  const phone = parsePhone(env?.VITE_CONTACT_PHONE);
  return { telegram, email, phone, any: Boolean(telegram || email || phone) };
}
