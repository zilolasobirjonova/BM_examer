import client from './client';
import { get } from './http';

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
