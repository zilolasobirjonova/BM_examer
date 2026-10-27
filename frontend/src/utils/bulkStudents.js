import { translate } from '../i18n/core';

// Ommaviy o'quvchi yaratish (Bosqich 9b): fayl tekshiruvi va natijani matn/CSV'ga aylantirish.
// Parollar bu yerda hech qayerga yozilmaydi — faqat chaqiruvchi bergan massivdan satr yasaladi.
// Konstantalar shu yerda (api/users.js ularni qayta eksport qiladi): testlarda `api/users` qisman mock qilinsa ham modul ishlaydi.
export const BULK_MAX_ROWS = 100;
export const BULK_MAX_BYTES = 2 * 1024 * 1024;
export const BULK_TEMPLATE_URL = '/users/bulk-students/template/';
export const BULK_EXTENSIONS = ['.xlsx', '.csv'];
export const BULK_MAX_MB = BULK_MAX_BYTES / (1024 * 1024);

/** Mijoz tomonidagi tekshiruv (backend baribir qayta tekshiradi). @returns {string} xato matni yoki '' */
export function validateBulkFile(file) {
  if (!file) return '';
  const name = String(file.name || '').toLowerCase();
  if (!BULK_EXTENSIONS.some((ext) => name.endsWith(ext))) return translate('users.bulk.file.badType');
  if (file.size === 0) return translate('users.bulk.file.empty');
  if (file.size > BULK_MAX_BYTES) return translate('users.bulk.file.tooBig', { mb: BULK_MAX_MB });
  return '';
}

/** Excel/CSV formula-injection: `= + - @` (va tab/CR) bilan boshlangan katak oldiga `'` qo'yiladi. */
function safeCell(value) {
  const text = String(value ?? '');
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** CSV katak: UTF-8, `"` ikkilanadi, ajratgich/qator/qo'shtirnoq bo'lsa qo'shtirnoqqa olinadi. */
export function csvCell(value) {
  const text = safeCell(value);
  return /[",\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const BOM = String.fromCharCode(0xfeff);
const head = () => [translate('users.export.no'), translate('users.export.name'), translate('users.export.login'), translate('users.export.password')];
const rowOf = (a, i) => [a.row ?? i + 1, a.full_name, a.username, a.temporary_password];

/** Excel/Word'ga joylashtirish uchun TAB bilan ajratilgan matn (sarlavha bilan). */
export function accountsToTsv(accounts) {
  const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  return [head(), ...accounts.map(rowOf)].map((r) => r.map(clean).join('\t')).join('\n');
}

/** CSV with BOM so Excel opens Cyrillic and Uzbek letters correctly. */
export function accountsToCsv(accounts) {
  return `${BOM}${[head(), ...accounts.map(rowOf)].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** Foydalanuvchiga uzatish uchun tayyor matn. */
export function credentialsMessage({ username, temporary_password: password }) {
  return translate('users.temp.message', { username, password });
}
