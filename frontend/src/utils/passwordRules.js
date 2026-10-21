// Parol almashtirish qoidalari — Profil sahifasi va majburiy almashtirish sahifasi (/change-password) uchun BITTA joyda.
// Backend Django validatorlari (juda oddiy/faqat raqamli parol va h.k.) qo'shimcha xatoni `new_password` maydonida qaytaradi.
export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_FIELDS = ['old_password', 'new_password'];

/** @returns {{old_password?: string, new_password?: string, confirm?: string}} bo'sh obyekt = xato yo'q */
export function validatePasswordChange({ old, next, confirm }, { oldLabel = 'Eski parolni kiriting.' } = {}) {
  const errors = {};
  if (!old) errors.old_password = oldLabel;
  if (!next) errors.new_password = 'Yangi parolni kiriting.';
  else if (next.length < MIN_PASSWORD_LENGTH) errors.new_password = `Yangi parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak.`;
  else if (next === old) errors.new_password = 'Yangi parol eskisidan farq qilishi kerak.';
  if (!errors.new_password && confirm !== next) errors.confirm = 'Parollar mos kelmadi.';
  return errors;
}
