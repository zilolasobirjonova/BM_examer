// Savol rasmi uchun: avatar bilan bir xil qoida (backend validate_image_file: JPEG/PNG/GIF/WEBP, <= 5 MB).
export {
  AVATAR_TYPES as IMAGE_TYPES,
  AVATAR_MAX_BYTES as IMAGE_MAX_BYTES,
  validateAvatarFile as validateImageFile,
} from './avatar';
