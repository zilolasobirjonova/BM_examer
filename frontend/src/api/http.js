import client from './client';

// Barcha funksiyalar: (params, { signal }) -> Promise<data>. `signal` (AbortSignal) so'rovni bekor qiladi.
// Bo'sh qiymatlar ('' / null / undefined) so'rovga qo'shilmaydi — filtr "Barchasi" holati uchun qulay.
export function cleanParams(params = {}) {
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== null && value !== undefined) out[key] = value;
  }
  return out;
}

export const get = (url, params, { signal } = {}) => client.get(url, { params: cleanParams(params), signal }).then((r) => r.data);
