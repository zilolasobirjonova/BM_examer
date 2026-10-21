// Sinf darajasi (1-11) yordamchilari (Bosqich 12b). Backend: User.grade_level (1..11|null), Test.grade_levels ([int], [] = cheklanmagan).

export const GRADE_MIN = 1;
export const GRADE_MAX = 11;
export const GRADES = Object.freeze(Array.from({ length: GRADE_MAX - GRADE_MIN + 1 }, (_, i) => GRADE_MIN + i));

/** Select uchun: [{value:'1', label:'1-sinf'}, ...]; `emptyLabel` berilsa boshiga bo'sh qiymatli variant qo'shiladi. */
export function gradeOptions(emptyLabel) {
  const list = GRADES.map((g) => ({ value: String(g), label: `${g}-sinf` }));
  return emptyLabel ? [{ value: '', label: emptyLabel }, ...list] : list;
}

/** To'g'ri daraja (1..11 butun) bo'lsa son, aks holda null. "5" ham qabul qilinadi. */
export function parseGrade(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= GRADE_MIN && n <= GRADE_MAX ? n : null;
}

/** 5 -> "5-sinf"; null/yaroqsiz -> "". */
export function formatGrade(value) {
  const n = parseGrade(value);
  return n === null ? '' : `${n}-sinf`;
}

/**
 * Darajalar ro'yxati -> qisqa matn. Ketma-ket darajalar oraliq bo'ladi:
 *   [5] -> "5-sinf", [5,6,7] -> "5–7-sinflar", [5,7] -> "5, 7-sinflar", [1,2,3,5,7,8] -> "1–3, 5, 7–8-sinflar", [] -> "".
 * Saralanadi, takrorlar va yaroqsiz qiymatlar tashlanadi.
 */
export function formatGrades(levels) {
  const list = [...new Set((Array.isArray(levels) ? levels : []).map(parseGrade).filter((n) => n !== null))].sort((a, b) => a - b);
  if (list.length === 0) return '';
  if (list.length === 1) return `${list[0]}-sinf`;
  const parts = [];
  let start = list[0];
  let prev = list[0];
  const flush = () => parts.push(start === prev ? String(start) : `${start}–${prev}`);
  for (const n of list.slice(1)) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    flush();
    start = n;
    prev = n;
  }
  flush();
  return `${parts.join(', ')}-sinflar`;
}

/** Test darajalari ro'yxati: bo'sh -> "Barcha sinflar" (cheklanmagan) — jadval/tavsif uchun. */
export function gradesOrAll(levels) {
  return formatGrades(levels) || 'Barcha sinflar';
}

// --- Oynadan chiqish: yakunlanish sababi (TestAttempt.submit_reason)
export const SUBMIT_REASONS = Object.freeze({
  manual: { label: "Qo'lda", variant: 'neutral', warn: false },
  timeout: { label: 'Vaqt tugadi', variant: 'neutral', warn: false },
  leave_limit: { label: 'Oynadan chiqdi (avto)', variant: 'warning', warn: true },
  test_closed: { label: 'Test yakunlandi', variant: 'info', warn: false },
});

/** submit_reason -> {label, variant, warn, key} yoki null ('' / yo'q -> ko'rsatilmaydi; noma'lum -> "Test yakunlandi"). */
export function submitReasonInfo(reason) {
  if (reason == null || reason === '') return null;
  const known = SUBMIT_REASONS[reason];
  return { key: known ? reason : 'test_closed', ...(known || SUBMIT_REASONS.test_closed) };
}
