import { createContext } from 'react';

export const AuthContext = createContext(null);

// Ilova ishga tushganda tarmoq/5xx xatosida profilni qayta urinish oraliqlari (ms). Ular tugagach
// foydalanuvchi /login ga TUSHIRILMAYDI — "qayta urinish" holati ko'rsatiladi (tokenlar saqlanadi).
export const BOOT_RETRY_DELAYS = [500, 1500];
export const BOOT_ERROR_MESSAGE = "Serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.";
