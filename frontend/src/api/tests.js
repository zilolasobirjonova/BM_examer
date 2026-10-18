import client from './client';
import { get } from './http';

// Ro'yxat/tafsilot admin uchun ham (monitoring), teacher uchun — faqat O'Z testlari (boshqasiniki 404).
// Teacher/admin ro'yxatida `attempts_count` (tugallangan urinishlar) ham bor; student ro'yxatida yo'q.
export const listTests = (params, opts) => get('/tests/', params, opts);
export const getTest = (id, opts) => get(`/tests/${id}/`, undefined, opts);
export const listTestQuestions = (id, params, opts) => get(`/tests/${id}/questions/`, params, opts);

// --- O'qituvchi (va admin) amallari
// Test: title, description, subject(id), duration_minutes (1-600), difficulty, shuffle_questions, shuffle_choices,
// max_attempts (0 = cheksiz, 1..100), show_results. PUT TO'LIQ (title, subject, duration_minutes majburiy).
// Active testda subject/duration/difficulty/shuffle*/max_attempts o'zgarmagan holda yuborilsa mayli (faqat o'zgarsa 400);
// completed testni umuman tahrirlab bo'lmaydi (400, non_field_errors).
export const createTest = (data) => client.post('/tests/', data).then((r) => r.data);
export const updateTest = (id, data) => client.put(`/tests/${id}/`, data).then((r) => r.data);
// 409 test_has_attempts — urinishi bor testni o'chirib bo'lmaydi.
export const deleteTest = (id) => client.delete(`/tests/${id}/`).then((r) => r.data);
// draft -> active. 400 no_questions (savolsiz), 400/409 invalid_transition.
export const activateTest = (id) => client.post(`/tests/${id}/activate/`).then((r) => r.data);
// active -> completed. Javobda `closed_attempts`: avto-topshirilgan ochiq urinishlar soni.
export const completeTest = (id) => client.post(`/tests/${id}/complete/`).then((r) => r.data);
