import axios from 'axios';
import tokenStorage from './tokenStorage';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');

// Asosiy instance: Authorization header + 401 da avtomatik refresh.
export const client = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: { Accept: 'application/json' },
});

// Refresh uchun alohida, interceptor'siz instance — refresh so'rovi o'zi 401 olsa loop bo'lmaydi.
export const refreshClient = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: { Accept: 'application/json' },
});

// Refresh muvaffaqiyatsiz bo'lganda (AuthContext ro'yxatdan o'tkazadi) chaqiriladi.
let authFailureHandler = null;
export function setAuthFailureHandler(fn) {
  authFailureHandler = fn;
}

// Parallel 401 lar uchun BITTA refresh: barcha so'rovlar shu promise'ni kutadi.
let refreshPromise = null;

function refreshAccessToken() {
  if (!refreshPromise) {
    const refresh = tokenStorage.getRefresh();
    refreshPromise = refreshClient
      .post('/auth/refresh/', { refresh })
      .then((res) => {
        const { access, refresh: newRefresh } = res.data || {};
        if (!access) throw new Error('Refresh javobida access yo‘q');
        // Refresh rotation: backend har safar YANGI refresh qaytaradi (eskisi bekor). Uni DARHOL saqlaymiz;
        // parallel so'rovlar bitta promise'ni kutgani uchun eski refresh bilan ikkinchi so'rov ketmaydi.
        tokenStorage.setTokens({ access, ...(newRefresh ? { refresh: newRefresh } : {}) });
        return access;
      })
      .finally(() => {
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
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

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
      const newAccess = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${newAccess}`;
      return await client(original);
    } catch (refreshError) {
      // Qayta uringan so'rovning o'zi xato bergan bo'lsa (masalan 403/400) — sessiya tirik.
      if (refreshError?.config === original || refreshError?.config?._retry) {
        return Promise.reject(refreshError);
      }
      // Refresh token yaroqsiz (401/400/403) -> logout. Tarmoq uzilishi yoki 5xx bo'lsa
      // tokenlarni o'chirmaymiz (vaqtincha nosozlik uchun foydalanuvchini chiqarib yubormaymiz).
      const refreshStatus = refreshError?.response?.status;
      if (refreshStatus === 401 || refreshStatus === 400 || refreshStatus === 403) {
        handleSessionExpired();
      }
      return Promise.reject(error);
    }
  },
);

export default client;
