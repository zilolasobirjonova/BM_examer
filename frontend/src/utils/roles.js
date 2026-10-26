import { lazyLabels } from '../i18n/core';

export const ROLES = Object.freeze({
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
});

export const ROLE_HOME = Object.freeze({
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
});

// Yorliqlar tarjima kalitlaridan (common.roles.*), o'qilganda joriy tilda.
export const ROLE_LABELS = lazyLabels('common.roles', ['admin', 'teacher', 'student']);

/** Rol ma'lum (admin/teacher/student) mi? Noma'lum rolda redirect sikli bo'lmasligi uchun tekshiriladi. */
export function isKnownRole(role) {
  return Object.prototype.hasOwnProperty.call(ROLE_HOME, role);
}

/** Rolga mos bosh sahifa yo'li; noma'lum rol uchun /login. */
export function roleHome(role) {
  return ROLE_HOME[role] || '/login';
}

/** Open-redirect'dan himoya: faqat ichki yo'llarga ruxsat ("//evil.com" va "http:" yo'q). */
export function safeInternalPath(path) {
  if (typeof path !== 'string') return null;
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  return path;
}
