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

export const ROLE_LABELS = Object.freeze({
  admin: 'Administrator',
  teacher: "O'qituvchi",
  student: "O'quvchi",
});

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
