import { safeInternalPath } from './roles';

// Backend `Notification.kind` qiymatlari (backend/apps/notifications/models.py).
export const KIND_APPROVED = 'teacher_request_approved';
export const KIND_REJECTED = 'teacher_request_rejected';
export const KIND_REQUEST_NEW = 'teacher_request_new'; // adminlarga: yangi o'qituvchi so'rovi, link: /admin/users?teacher_request=pending
export const KIND_ANSWERS = 'answers_revealed';
// Bosqich 8: sinflar.
export const KIND_ASSIGNED = 'test_assigned'; // link: /student/tests/<id>
export const KIND_CLASS_ADDED = 'class_added'; // link: /student

/** Bu turdagi bildirishnoma kelganda profil (rol / teacher_request) qayta yuklanadi. */
export const PROFILE_KINDS = new Set([KIND_APPROVED, KIND_REJECTED]);

/** Havola tugmasining yorlig'i (tur bo'yicha). */
export function linkLabel(kind) {
  if (kind === KIND_APPROVED) return "Panelga o'tish";
  if (kind === KIND_REJECTED) return "Profilga o'tish";
  if (kind === KIND_REQUEST_NEW) return "So'rovni ko'rish";
  if (kind === KIND_ANSWERS) return "Natijani ko'rish";
  if (kind === KIND_ASSIGNED) return 'Testni ochish';
  if (kind === KIND_CLASS_ADDED) return 'Bosh sahifa';
  return 'Ochish';
}

// Boshqaruv belgilari va bo'shliqlar: brauzer URL parseri tab/yangi qatorni tashlab yuboradi ("/\t/evil.com" -> "//evil.com").
// eslint-disable-next-line no-control-regex -- aynan boshqaruv belgilarini rad etamiz
const CONTROL_OR_SPACE = /[\u0000- \u007f-\u009f]/;

/**
 * Bildirishnoma havolasi uchun open-redirect / XSS himoyasi. Backend ham faqat `/` bilan boshlanuvchi yo'lni qabul qiladi,
 * lekin frontend unga ishonmaydi: `//host`, `\`, `http://`, `javascript:`, boshqaruv belgilari va origin'ni o'zgartiradigan
 * har qanday narsa -> null (navigatsiya QILINMAYDI).
 * @returns {string|null} xavfsiz ichki yo'l yoki null
 */
export function safeNotificationLink(link) {
  const path = safeInternalPath(link);
  if (!path || CONTROL_OR_SPACE.test(path)) return null;
  try {
    const base = 'http://bm.invalid';
    const url = new URL(path, base);
    if (url.origin !== base) return null;
  } catch {
    return null;
  }
  return path;
}

/** Panel nechta oxirgi bildirishnomani ko'rsatadi. */
export const PANEL_LIMIT = 10;

/** Imtihon yechish sahifasida (`/student/take/:id`) polling va toast YO'Q. */
export function isExamPath(pathname) {
  return /^\/student\/take(\/|$)/.test(pathname || '');
}

/** 99 dan oshsa "99+". */
export function badgeText(count) {
  return count > 99 ? '99+' : String(count);
}
