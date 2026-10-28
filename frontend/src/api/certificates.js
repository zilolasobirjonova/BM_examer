import client from './client';
import { downloadFile } from './download';

// Sertifikat (Bosqich 14a kontrakti).
//  - GET /results/attempt/{id}/certificate/ -> PDF (blob; Content-Disposition fayl nomi, CORS ochilmagan bo'lsa `sertifikat-{id}.pdf`).
//    Student: o'zi, natijalar ochiq bo'lsa (aks holda 403 `certificate_unavailable`); teacher — o'z testi; admin — hammasi.
//    409 `attempt_not_finished`, 404 `certificate_not_found`.
//  - GET /certificates/verify/{kod}/ — OMMAVIY (autentifikatsiyasiz): 200 {valid:true, student_name, test_title, subject, score,
//    max_score, percentage, degree, issued_at} yoki 404 {valid:false, code:'certificate_not_found'}.

/** @returns {Promise<string>} saqlangan fayl nomi */
export const downloadCertificate = (attemptId, opts = {}) =>
  downloadFile(`/results/attempt/${attemptId}/certificate/`, { fallbackName: `sertifikat-${attemptId}.pdf`, ...opts });

/** Kodni backend qoidasi bilan bir xil kanonik ko'rinishga keltiradi: katta harf, bo'shliq/chiziq/boshqa belgilarsiz. */
export function normalizeCertificateCode(raw) {
  return String(raw ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
}

/** Mijoz tomonidagi yengil tekshiruv (qat'iy qoida backendda): 6..12 ta harf/raqam. */
export function isPlausibleCertificateCode(code) {
  return /^[A-Z0-9]{6,12}$/.test(code);
}

/**
 * Ommaviy tekshiruv. `skipAuth: true` — Authorization yuborilmaydi va 401 da refresh/logout tsikli ishga tushmaydi
 * (token bo'lmagan mehmon uchun ham, tizimga kirgan foydalanuvchi uchun ham bir xil). 404 -> `{valid:false}` (xato emas);
 * boshqa xatolar (429, tarmoq, 5xx) tashlanadi.
 */
export async function verifyCertificate(code, { signal } = {}) {
  try {
    const res = await client.get(`/certificates/verify/${encodeURIComponent(code)}/`, { skipAuth: true, signal });
    return res.data;
  } catch (err) {
    if (err?.response?.status === 404) return { valid: false, code: err.response.data?.code || 'certificate_not_found' };
    throw err;
  }
}

/**
 * 1-o'rin sertifikati (sinf jamlama jadvali): GET /classes/{id}/summary/certificate/?tests=&title=&student= -> PDF (blob).
 * 409 `certificate_not_eligible`, 409 `tie_for_first` ({first_place_student_ids}: `student` kerak), 400 `student_not_first`.
 * @returns {Promise<string>} saqlangan fayl nomi
 */
export const downloadClassFirstCertificate = (classId, { tests, title, student, ...opts } = {}) =>
  downloadFile(`/classes/${classId}/summary/certificate/`, {
    params: { tests: tests?.length ? tests.join(',') : '', title: (title ?? '').trim(), student },
    fallbackName: `diplom-${classId}.pdf`,
    ...opts,
  });
