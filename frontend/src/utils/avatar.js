export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

/** Rasm faylini yuklashdan oldin tekshiradi (backend bilan bir xil qoida). Xato matni yoki '' (yaroqli). */
export function validateAvatarFile(file) {
  if (!file) return '';
  if (!AVATAR_TYPES.includes(file.type)) return 'Faqat JPEG, PNG, GIF yoki WEBP rasm yuklash mumkin.';
  if (file.size > AVATAR_MAX_BYTES) return 'Rasm hajmi 5 MB dan oshmasligi kerak.';
  return '';
}