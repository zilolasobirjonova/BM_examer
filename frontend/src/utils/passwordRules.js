import { translate } from '../i18n/core';

// Parol almashtirish qoidalari — Profil sahifasi va majburiy almashtirish sahifasi (/change-password) uchun BITTA joyda.
// Backend Django validatorlari (juda oddiy/faqat raqamli parol va h.k.) qo'shimcha xatoni `new_password` maydonida qaytaradi.
export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_FIELDS = ['old_password', 'new_password'];

/** @returns {{old_password?: string, new_password?: string, confirm?: string}} bo'sh obyekt = xato yo'q */
export function validatePasswordChange({ old, next, confirm }, { oldLabel = translate('auth.password.oldRequired') } = {}) {
  const errors = {};
  if (!old) errors.old_password = oldLabel;
  if (!next) errors.new_password = translate('auth.password.newRequired');
  else if (next.length < MIN_PASSWORD_LENGTH) errors.new_password = translate('auth.password.tooShort', { min: MIN_PASSWORD_LENGTH });
  else if (next === old) errors.new_password = translate('auth.password.same');
  if (!errors.new_password && confirm !== next) errors.confirm = translate('auth.password.mismatch');
  return errors;
}
