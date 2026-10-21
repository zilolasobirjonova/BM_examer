import client from './client';
import { filenameFromDisposition, normalizeBlobError } from './download';
import { get } from './http';
import { BULK_MAX_BYTES, BULK_MAX_ROWS, BULK_TEMPLATE_URL } from '../utils/bulkStudents';

// params: search, role, is_active, teacher_request ('pending' | 'rejected' | ''), ordering, page, page_size.
export const listUsers = (params, opts) => get('/users/', params, opts);
// Javobda `pending_teacher_requests` (kutilayotgan o'qituvchi so'rovlari soni) bor.
export const getUserStats = (opts) => get('/users/stats/', undefined, opts);
export const getUser = (id, opts) => get(`/users/${id}/`, undefined, opts);

// is_active=false va bo'sh satr (masalan, emailni tozalash) YUBORILISHI kerak, shuning uchun cleanParams ishlatilmaydi.
// 409 last_admin: oxirgi faol adminni nofaol qilish / rolini tushirish mumkin emas.
export const updateUser = (id, data) => client.put(`/users/${id}/`, data).then((r) => r.data);
// 204. 409 user_has_data (testlari/banklari/natijalari bor: "nofaol qiling"), 409 last_admin, 400 cannot_delete_self.
export const deleteUser = (id) => client.delete(`/users/${id}/`).then((r) => r.data);

// O'qituvchi so'rovi (faqat admin). Javob: yangilangan user. 409 no_pending_request — so'rov allaqachon hal qilingan.
export const approveTeacher = (id) => client.post(`/users/${id}/approve-teacher/`).then((r) => r.data);
export const rejectTeacher = (id) => client.post(`/users/${id}/reject-teacher/`).then((r) => r.data);

// --- Bosqich 9b: parolni tiklash, yaratish, ommaviy o'quvchi yaratish ---

// Admin: o'zidan boshqa hamma; teacher: faqat O'Z sinfi o'quvchisi. Javob (Cache-Control: no-store):
// {username, full_name, temporary_password, must_change_password}. Parol BIR MARTA ko'rsatiladi — chaqiruvchi saqlamasin.
// Xatolar: 400 cannot_reset_self / user_inactive, 404 (begona o'quvchi — mavjudligi oshkor qilinmaydi), 429.
export const resetPassword = (id) => client.post(`/users/${id}/reset-password/`).then((r) => r.data);

// Admin: {username, first_name?, last_name?, email?, phone?, role, password?} -> 201 user (+ temporary_password, parol berilmasa).
// UI parol yubormaydi (faqat avtomatik vaqtinchalik parol oqimi). 400 maydon xatolari (username/email band va h.k.).
export const createUser = (data) => client.post('/users/', data).then((r) => r.data);

// Ommaviy yaratish: <= 100 qator, parol hash'i sekin (~1.5-2.5 daqiqa/100 qator) -> faqat shu so'rov uchun 5 daqiqa timeout.
export const BULK_TIMEOUT_MS = 300000;
export { BULK_MAX_BYTES, BULK_MAX_ROWS, BULK_TEMPLATE_URL };

/**
 * Fayldan o'quvchilar yaratish (admin va teacher). `response`: 'json' (ekranda) | 'xlsx' (fayl).
 * @returns {Promise<{kind:'json', data:{created:number, class_added:number, accounts:Array}}
 *   | {kind:'xlsx', blob:Blob, filename:string|null, created:number|null}>}
 * `gradeLevel` (1-11, ixtiyoriy) — Bosqich 12b. Xatolar (parseApiError): 400 import_errors ({errors:[{row, errors:[]}]}), too_many_rows, invalid_class, file_required,
 * invalid_file_type, file_too_large, invalid_file, missing_column, empty_file; 409 conflict; 415; 429.
 */
export async function bulkCreateStudents({ file, classId, nameOrder = 'last_first', response = 'json', gradeLevel }, { signal } = {}) {
  const form = new FormData();
  form.append('file', file);
  if (classId) form.append('class_id', String(classId));
  if (gradeLevel) form.append('grade_level', String(gradeLevel)); // hamma yaratilganlar uchun default daraja (fayldagi `grade` ustuni ustun); 400 invalid_grade_level
  form.append('name_order', nameOrder);
  form.append('response', response);
  const isXlsx = response === 'xlsx';
  let res;
  try {
    res = await client.post('/users/bulk-students/', form, { timeout: BULK_TIMEOUT_MS, signal, responseType: isXlsx ? 'blob' : 'json' });
  } catch (err) {
    if (isXlsx) await normalizeBlobError(err); // xato javobi ham Blob bo'ladi -> JSON
    throw err;
  }
  if (!isXlsx) return { kind: 'json', data: res.data };
  const headers = res.headers || {};
  const read = (name) => (typeof headers.get === 'function' ? headers.get(name) : headers[name]);
  const count = Number.parseInt(read('x-created-count'), 10);
  return {
    kind: 'xlsx',
    blob: res.data,
    filename: filenameFromDisposition(read('content-disposition')),
    created: Number.isFinite(count) ? count : null,
  };
}
