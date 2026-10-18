export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** .xlsx va <= 5 MB ni yuklashdan OLDIN tekshiradi (backend: 5 MB, faqat .xlsx). Xato matni yoki '' (yaroqli). */
export function validateExcelFile(file) {
  if (!file) return '';
  if (!/\.xlsx$/i.test(file.name)) return "Faqat .xlsx (Excel) fayl yuklash mumkin. Shablonni yuklab olib to'ldiring.";
  if (file.size === 0) return "Fayl bo'sh.";
  if (file.size > IMPORT_MAX_BYTES) return 'Fayl hajmi 5 MB dan oshmasligi kerak.';
  return '';
}
