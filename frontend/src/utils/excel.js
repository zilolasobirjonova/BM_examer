import { translate } from '../i18n/core';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** .docx va <= 5 MB ni yuklashdan OLDIN tekshiradi (backend: 5 MB, faqat .docx). Xato matni yoki '' (yaroqli). */
export function validateWordFile(file) {
  if (!file) return '';
  if (!/\.docx$/i.test(file.name)) return translate('teacher.import.fileErrors.notDocx');
  if (file.size === 0) return translate('teacher.import.fileErrors.empty');
  if (file.size > IMPORT_MAX_BYTES) return translate('teacher.import.fileErrors.tooBig');
  return '';
}

/** .xlsx va <= 5 MB ni yuklashdan OLDIN tekshiradi (backend: 5 MB, faqat .xlsx). Xato matni yoki '' (yaroqli). */
export function validateExcelFile(file) {
  if (!file) return '';
  if (!/\.xlsx$/i.test(file.name)) return translate('teacher.import.fileErrors.notXlsx');
  if (file.size === 0) return translate('teacher.import.fileErrors.empty');
  if (file.size > IMPORT_MAX_BYTES) return translate('teacher.import.fileErrors.tooBig');
  return '';
}
