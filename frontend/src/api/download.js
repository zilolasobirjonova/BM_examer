import client, { UPLOAD_TIMEOUT_MS } from './client';
import { cleanParams } from './http';

/**
 * Fayl yuklab olish JWT header talab qiladi (oddiy <a href> ishlamaydi), shuning uchun so'rov axios (blob) orqali
 * yuboriladi va brauzer orqali saqlanadi. Fayl nomi Content-Disposition'dan olinadi; backend CORS'da bu sarlavha
 * `Access-Control-Expose-Headers` da bo'lmasa brauzer uni o'qiy olmaydi — shunda `fallbackName` ishlatiladi.
 */

/** Content-Disposition (filename="a.xlsx" yoki filename* UTF-8 shakli) -> fayl nomi; yaroqsiz bo'lsa null. */
export function filenameFromDisposition(header) {
  if (!header || typeof header !== 'string') return null;
  const star = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(header);
  let name = null;
  if (star) {
    try {
      name = decodeURIComponent(star[2].trim());
    } catch {
      name = null;
    }
  }
  if (!name) {
    const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
    name = plain ? (plain[1] ?? plain[2] ?? '').trim() : null;
  }
  if (!name) return null;
  // Yo'l ajratgichlari va boshqaruv belgilarini almashtiramiz (faqat fayl nomi bo'lsin).
  // eslint-disable-next-line no-control-regex -- boshqaruv belgilarini ataylab olib tashlaymiz
  const safe = name.replace(/[\\/\u0000-\u001f]/g, '_').trim();
  return safe || null;
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Brauzer yuklashni boshlashi uchun URL darhol emas, birozdan keyin bo'shatiladi.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// responseType:'blob' bilan xato javobi ham Blob bo'ladi — JSON'ga qaytaramiz (parseApiError tushunishi uchun).
export async function normalizeBlobError(err) {
  const data = err?.response?.data;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      try {
        err.response.data = JSON.parse(text);
      } catch {
        err.response.data = text;
      }
    } catch {
      err.response.data = {};
    }
  }
}

/** @returns {Promise<string>} saqlangan fayl nomi */
export async function downloadFile(url, { params, fallbackName = 'download', signal } = {}) {
  let res;
  try {
    res = await client.get(url, { params: cleanParams(params), responseType: 'blob', signal, timeout: UPLOAD_TIMEOUT_MS });
  } catch (err) {
    await normalizeBlobError(err);
    throw err;
  }
  const headers = res.headers || {};
  const disposition = typeof headers.get === 'function' ? headers.get('content-disposition') : headers['content-disposition'];
  const name = filenameFromDisposition(disposition) || fallbackName;
  saveBlob(res.data, name);
  return name;
}
