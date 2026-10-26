import { lazyLabels, translate } from '../i18n/core';

// Sinflar va testni sinflarga tayinlash (Bosqich 8) uchun toza yordamchilar.

/** Bir so'rovda ko'pi bilan nechta o'quvchi qo'shiladi (backend MAX_BATCH bilan bir xil). */
export const MAX_BATCH = 500;
export const CLASS_NAME_MAX = 100;
export const CLASS_DESCRIPTION_MAX = 300;
/** Django username uzunligi (AbstractUser). */
export const USERNAME_MAX = 150;

// Backend ataylab "kod noto'g'ri", "sinfingiz uchun emas" va "sinf darajangiz uchun emas" holatlarini farqlamaydi (mavjudligi oshkor bo'lmasin).
// Matn backend by-code 404 matni bilan bir xil (Bosqich 12a); backend detail kelsa o'sha ko'rsatiladi, bu — zaxira.
// Matnlar tarjima kalitlaridan (grades.classes.*): funksiya — chaqiruv vaqtida joriy tilda.
export const classTestNotFound = () => translate('grades.classes.testNotFound');
export const classTestGone = () => translate('grades.classes.testGone');

export const ACCESS_CODE = 'code';
export const ACCESS_CLASSES = 'classes';
export const ACCESS_LABELS = lazyLabels('grades.classes.access', ['code', 'classes']);

/**
 * Username'lar matnini massivga ajratadi: yangi qator / vergul / nuqtali vergul / probel / tab bo'yicha.
 * Bosh-oxiridagi "@" olib tashlanadi, bo'shlar tashlanadi, takrorlar (katta-kichik harfsiz) bitta qoladi (birinchisi saqlanadi).
 * @returns {{names: string[], duplicates: number, tooLong: string[], overLimit: boolean, total: number}}
 *   names — yaroqli (<= USERNAME_MAX) tozalangan ro'yxat; duplicates — tashlangan takrorlar soni;
 *   tooLong — USERNAME_MAX dan uzun (yuborilmaydi); overLimit — names.length > limit; total — takrorsiz jami.
 */
export function parseUsernames(text, limit = MAX_BATCH) {
  const seen = new Set();
  const names = [];
  const tooLong = [];
  let duplicates = 0;
  for (const raw of String(text ?? '').split(/[\s,;]+/)) {
    const name = raw.replace(/^@+/, '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    if (name.length > USERNAME_MAX) tooLong.push(name);
    else names.push(name);
  }
  return { names, duplicates, tooLong, overLimit: names.length > limit, total: names.length + tooLong.length };
}

/** `access` qiymati -> ko'rsatiladigan yorliq. */
export function accessLabel(test) {
  return test?.access === ACCESS_CLASSES ? ACCESS_LABELS.classes : ACCESS_LABELS.code;
}

/** Testga tayinlangan sinf nomlari (staff: assigned_classes_info; bo'lmasa bo'sh). */
export function assignedClassNames(test) {
  return (test?.assigned_classes_info ?? []).map((c) => c.name);
}

/** "9-A, 9-B" yoki "3 ta sinf" (juda ko'p bo'lsa). */
export function classNamesText(test, max = 3) {
  const names = assignedClassNames(test);
  if (names.length <= max) return names.join(', ');
  return `${names.slice(0, max).join(', ')} ${translate('grades.classes.andMore', { count: names.length - max })}`;
}

/** Test tayinlash tanlovi validatsiyasi: 'classes' bo'lsa kamida 1 sinf. @returns {string} xato matni yoki ''. */
export function validateAccess(access, classIds) {
  if (access === ACCESS_CLASSES && (!classIds || classIds.length === 0)) return translate('grades.classes.pickAtLeastOne');
  return '';
}

/** Tayinlash payload'i: 'code' da class_ids YUBORILMAYDI. */
export function assignPayload(access, classIds) {
  return access === ACCESS_CLASSES ? { access, class_ids: classIds.map(Number) } : { access: ACCESS_CODE };
}

/** Ikki id to'plami teng emasmi (tartibsiz, matn/son farqsiz). */
export function sameIds(a, b) {
  const x = new Set((a ?? []).map(String));
  const y = new Set((b ?? []).map(String));
  if (x.size !== y.size) return false;
  for (const v of x) if (!y.has(v)) return false;
  return true;
}

/** Test ro'yxatidan shu sinfga tayinlanganlarini ajratadi (mijoz filtri: assigned_classes_info bo'yicha). */
export function testsOfClass(tests, classId) {
  return (tests ?? []).filter((t) => (t.assigned_classes_info ?? []).some((c) => String(c.id) === String(classId)));
}

/** Backend maydon xatosi kalitlari (tayinlash): assigned_classes | class_ids | access. */
export function pickAccessError(fieldErrors = {}) {
  return fieldErrors.assigned_classes || fieldErrors.class_ids || fieldErrors.access || '';
}
