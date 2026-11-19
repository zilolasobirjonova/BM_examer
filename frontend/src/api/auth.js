import client, { UPLOAD_TIMEOUT_MS } from './client';
import tokenStorage from './tokenStorage';

// Login/register: Authorization header yuborilmaydi va 401 da refresh urinilmaydi (skipAuth).
// Uxlab yotgan (bepul hosting) server uyg'onishi ~50 s oladi: login/register uchun umumiy 20 s chegarasi yetmaydi.
export const COLD_START_TIMEOUT_MS = 90000;

export const login = (username, password) =>
  client.post('/auth/login/', { username, password }, { skipAuth: true, timeout: COLD_START_TIMEOUT_MS }).then((r) => r.data);

// payload: username, password, role, first_name?, last_name?, email?, phone?, `grade_level?` (1..11; faqat o'quvchi — Bosqich 12b).
export const register = (payload) =>
  client.post('/auth/register/', payload, { skipAuth: true, timeout: COLD_START_TIMEOUT_MS }).then((r) => r.data);

// Faqat student. Javob: yangilangan profil (teacher_request: 'pending'). 409 already_requested.
export const requestTeacher = () => client.post('/auth/request-teacher/').then((r) => r.data);

export const getProfile = () => client.get('/auth/profile/').then((r) => r.data);

// data — oddiy obyekt (JSON) yoki FormData (avatar yuklash uchun). `grade_level`: 1..11 yoki null (tozalash) — faqat o'quvchi;
// teacher/admin uchun null'dan boshqa qiymat 400 (maydon xatosi `grade_level`). Backend PUT'ni ham qisman yangilash deb qabul qiladi.
export const updateProfile = (data) => {
  const isUpload = typeof FormData !== 'undefined' && data instanceof FormData;
  return client.put('/auth/profile/', data, isUpload ? { timeout: UPLOAD_TIMEOUT_MS } : undefined).then((r) => r.data);
};

// Javob: {detail, access, refresh} — backend eski refresh tokenlarni bekor qiladi, shuning uchun
// yangi juftlik DARHOL saqlanadi (aks holda keyingi refresh 401 beradi va foydalanuvchi chiqib ketadi).
export const changePassword = (old_password, new_password) =>
  client.post('/auth/change-password/', { old_password, new_password }).then((r) => {
    const { access, refresh } = r.data || {};
    if (access || refresh) tokenStorage.setTokens({ ...(access ? { access } : {}), ...(refresh ? { refresh } : {}) });
    return r.data;
  });

// Serverda refresh tokenni bekor qiladi (blacklist). Authorization yuborilmaydi (skipAuth): access
// muddati o'tgan bo'lsa ham ishlaydi va 401 -> refresh loop bo'lmaydi. Qisqa timeout — logout osilib qolmasin.
export const LOGOUT_TIMEOUT_MS = 4000;
export const logout = (refresh) =>
  client.post('/auth/logout/', { refresh }, { skipAuth: true, timeout: LOGOUT_TIMEOUT_MS }).then((r) => r.data);
