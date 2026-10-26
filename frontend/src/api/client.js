import axios from 'axios';
import tokenStorage from './tokenStorage';
import { getDeviceId } from '../utils/deviceId';
import { getLanguage } from '../i18n/core';

// Prod build'da VITE_API_URL majburiy (fail-fast): berilmasa build 127.0.0.1 ga murojaat qiladigan
// ilovani jimgina yetkazib qo'ymasin. Dev/test'da default qoladi.
if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
  throw new Error('VITE_API_URL berilmagan: prod build uchun backend API manzilini ko‘rsating (frontend/.env.production yoki build env).');
}
export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');

export const DEFAULT_TIMEOUT_MS = 20000;
// Fayl yuklash (avatar) sekin aloqada uzoq davom etadi: 20 s da uzilib qolmasin.
export const UPLOAD_TIMEOUT_MS = 120000;

// Asosiy instance: Authorization header + 401 da avtomatik refresh.
export const client = axios.create({
  baseURL: API_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

// Refresh uchun alohida, interceptor'siz instance — refresh so'rovi o'zi 401 olsa loop bo'lmaydi.
export const refreshClient = axios.create({
  baseURL: API_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

// Refresh muvaffaqiyatsiz bo'lganda (AuthContext ro'yxatdan o'tkazadi) chaqiriladi.
let authFailureHandler = null;
export function setAuthFailureHandler(fn) {
  authFailureHandler = fn;
}

// Majburiy parol almashtirish (Bosqich 9b): backend must_change_password=true foydalanuvchiga ruxsat etilmagan HAR BIR
// endpointda 403 {code:'password_change_required'} beradi. AuthContext shu handler orqali bayroqni o'rnatadi ->
// ProtectedRoute /change-password ga yo'naltiradi. Bu 401 EMAS: refresh/logout tsikli bo'lmaydi.
export const PASSWORD_CHANGE_CODE = 'password_change_required';
let passwordChangeHandler = null;
export function setPasswordChangeHandler(fn) {
  passwordChangeHandler = fn;
}

// Tablararo mutex: bir nechta tab bir vaqtda refresh qilmasin (backend ROTATE+BLACKLIST: bir xil
// refresh bilan ikkinchi so'rov 401 beradi va ikkala tab ham chiqib ketardi). navigator.locks
// bo'lmasa (eski brauzer / jsdom) — faqat shu tab ichidagi `refreshPromise` himoya qiladi.
export const REFRESH_LOCK = 'bm-refresh';
function withRefreshLock(fn) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (locks && typeof locks.request === 'function') return locks.request(REFRESH_LOCK, fn);
  return fn();
}

// Parallel 401 lar uchun BITTA refresh: barcha so'rovlar shu promise'ni kutadi.
let refreshPromise = null;

// Sessiya refresh paytida o'zgardi (logout / boshqa akkaunt): natija yozilmaydi.
function sessionChangedError() {
  const err = new Error('Sessiya refresh paytida o‘zgardi');
  err.code = 'SESSION_CHANGED';
  return err;
}

async function doRefresh(sentRefresh) {
  const epochAtStart = tokenStorage.getEpoch();
  // Lock ichida token'ni QAYTA o'qiymiz: kutish paytida boshqa tab yangilagan bo'lishi mumkin.
  const current = tokenStorage.getRefresh();
  if (!current) throw sessionChangedError();
  if (sentRefresh && current !== sentRefresh) {
    const access = tokenStorage.getAccess();
    if (access) return access; // boshqa tab allaqachon yangilagan — refresh yubormaymiz
  }
  try {
    const res = await refreshClient.post('/auth/refresh/', { refresh: current });
    if (tokenStorage.getEpoch() !== epochAtStart) throw sessionChangedError(); // logout bo'lgan: tiriltirmaymiz
    const { access, refresh: newRefresh } = res.data || {};
    if (!access) throw new Error('Refresh javobida access yo‘q');
    // Refresh rotation: backend har safar YANGI refresh qaytaradi (eskisi bekor). Uni DARHOL saqlaymiz.
    tokenStorage.setTokens({ access, ...(newRefresh ? { refresh: newRefresh } : {}) });
    return access;
  } catch (err) {
    const st = err?.response?.status;
    if (st === 401 || st === 400 || st === 403) {
      // Boshqa tab shu orada yangilagan bo'lishi mumkin (u bizning R1 ni allaqachon sarflagan):
      // tokenlar yuborilganidan farq qilsa — sessiya tirik, tozalamaymiz, yangi access bilan qayta uriniladi.
      const now = tokenStorage.getRefresh();
      const access = tokenStorage.getAccess();
      if (now && now !== current && access && tokenStorage.getEpoch() === epochAtStart) return access;
    }
    throw err;
  }
}

function refreshAccessToken(sentRefresh) {
  if (!refreshPromise) {
    refreshPromise = withRefreshLock(() => doRefresh(sentRefresh)).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function handleSessionExpired() {
  tokenStorage.clear();
  if (authFailureHandler) authFailureHandler();
  else if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

client.interceptors.request.use((config) => {
  if (!config.skipAuth) {
    const token = tokenStorage.getAccess();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  // Bitta urinish — bitta qurilma (Bosqich 10b): har so'rovda doimiy tasodifiy qurilma ID'si.
  config.headers['X-Device-Id'] = getDeviceId();
  // Bosqich 16a: interfeys tili (backend hozircha e'tiborsiz qoldiradi — kelajakda xabarlarni tilga moslash uchun).
  config.headers['Accept-Language'] = getLanguage();
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status === 403 && error.response?.data?.code === PASSWORD_CHANGE_CODE) {
      passwordChangeHandler?.(); // idempotent: bayroq allaqachon true bo'lsa holat o'zgarmaydi (toast/qayta render yo'q)
      error.passwordChangeRequired = true;
      return Promise.reject(error);
    }

    // Faqat autentifikatsiyalangan so'rovdagi 401 va faqat bir marta urinish.
    if (status !== 401 || !original || original.skipAuth || original._retry) {
      return Promise.reject(error);
    }

    const refreshToken = tokenStorage.getRefresh();
    if (!refreshToken) {
      handleSessionExpired();
      return Promise.reject(error);
    }

    original._retry = true;

    // Race: bu so'rov eski token bilan ketgan, lekin boshqa so'rov token'ni allaqachon
    // yangilab bo'lgan bo'lsa — qayta refresh qilmasdan yangi token bilan takrorlaymiz.
    const sentWith = String(original.headers?.Authorization || '').replace(/^Bearer\s+/i, '');
    const current = tokenStorage.getAccess();
    if (!refreshPromise && current && sentWith && current !== sentWith) {
      original.headers.Authorization = `Bearer ${current}`;
      return client(original);
    }

    try {
      const newAccess = await refreshAccessToken(refreshToken);
      original.headers.Authorization = `Bearer ${newAccess}`;
      return await client(original);
    } catch (refreshError) {
      // Qayta uringan so'rovning o'zi xato bergan bo'lsa (masalan 403/400) — sessiya tirik.
      if (refreshError?.config === original || refreshError?.config?._retry) {
        return Promise.reject(refreshError);
      }
      // Refresh token yaroqsiz (401/400/403) -> logout. Tarmoq uzilishi yoki 5xx bo'lsa
      // tokenlarni o'chirmaymiz (vaqtincha nosozlik uchun foydalanuvchini chiqarib yubormaymiz).
      if (refreshError?.code === 'SESSION_CHANGED') return Promise.reject(error); // logout/akkaunt almashgan
      const refreshStatus = refreshError?.response?.status;
      if (refreshStatus === 401 || refreshStatus === 400 || refreshStatus === 403) {
        handleSessionExpired();
      }
      return Promise.reject(error);
    }
  },
);

export default client;
