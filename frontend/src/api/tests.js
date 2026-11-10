import client from './client';
import { get } from './http';

// Ro'yxat/tafsilot admin uchun ham (monitoring), teacher uchun — faqat O'Z testlari (boshqasiniki 404).
// Teacher/admin ro'yxatida `attempts_count` (tugallangan urinishlar) ham bor; student ro'yxatida yo'q.
// params: search, status, subject, difficulty, ordering, page, page_size, `access` ('code' | 'classes' — Bosqich 8),
// `grade` (1..11 — shu darajani o'z ichiga olgan testlar; yaroqsiz -> 400 invalid_grade; Bosqich 12b).
// Test obyektida `grade_levels` ([int], saralangan; [] = daraja bo'yicha cheklanmagan) — student ham ko'radi.
// Staff test obyektida: access, assigned_classes ([id]), assigned_classes_info ([{id,name}]); hammada is_class_test.
export const listTests = (params, opts) => get('/tests/', params, opts);
export const getTest = (id, opts) => get(`/tests/${id}/`, undefined, opts);
export const listTestQuestions = (id, params, opts) => get(`/tests/${id}/questions/`, params, opts);

// --- O'qituvchi (va admin) amallari
// Test: title, description, subject(id), duration_minutes (1-600), difficulty, shuffle_questions, shuffle_choices,
// max_attempts (0 = cheksiz, 1..100), show_results, `grade_levels` ([1..11], [] = cheklanmagan; draft VA active testda o'zgaradi,
// completed -> 400; Bosqich 12b). PUT TO'LIQ (title, subject, duration_minutes majburiy).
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

// Kimlar yecha oladi (Bosqich 8): {access: 'code' | 'classes', class_ids?: [id]} -> yangilangan test.
// draft VA active testda ishlaydi; completed -> 409 test_completed. access='classes' da kamida 1 sinf (400, maydon `assigned_classes`).
// access='code' da class_ids YUBORILMAYDI (eski tayinlashlar uziladi).
export const assignTest = (id, data) => client.post(`/tests/${id}/assign/`, data).then((r) => r.data);

// --- Tartib va nusxalash (Bosqich 10b)
// Savollar tartibi: FAQAT draft test (409 test_not_draft). `order` — testning BARCHA savol id'lari to'liq permutatsiyasi
// (takror/begona/yetishmaydigan id — 400 invalid_order). Atomik; javob {order:[...]}.
export const reorderTestQuestions = (id, order) => client.post(`/tests/${id}/questions/reorder/`, { order }).then((r) => r.data);
// Test nusxasi (faqat teacher; admin 403): yangi DRAFT test, yangi kod, access='code', sinflar tayinlanmaydi. title ixtiyoriy
// (default "<nom> (nusxa)", <= 200). 201 + test. 429 — `duplicate` throttle (30/min).
export const duplicateTest = (id, data = {}) => client.post(`/tests/${id}/duplicate/`, data).then((r) => r.data);

// Javoblar kaliti (Bosqich: formulali/javobsiz Word import). GET /tests/{id}/answer-key/ — testning BARCHA savollari (sahifalarsiz,
// to'g'ri javoblari bilan) + `needs_answers_count`; `?summary=1` — faqat sonlar va javobsiz savol id'lari (yengil).
// PUT shu manzilga {answers:[{question_id, choice_ids:[..]} | {question_id, accepted_answers:[..]}]} — FAQAT draft test (409 test_not_draft),
// atomik; 400 `answer_key_errors` {errors:[{question_id, errors:[..]}]}. Javob: GET bilan bir xil + `updated` (yangilangan savol id'lari).
export const getAnswerKey = (id, opts) => get(`/tests/${id}/answer-key/`, undefined, opts);
export const getAnswerKeySummary = (id, opts) => get(`/tests/${id}/answer-key/`, { summary: 1 }, opts);
export const saveAnswerKey = (id, answers) => client.put(`/tests/${id}/answer-key/`, { answers }).then((r) => r.data);

// Ballar (olimpiada 50 ballik tuzilma). answer-key PUT elementlarida ixtiyoriy `points` (0.1..100, <= 2 kasr); faqat `points`
// berilsa javob o'zgarmaydi. PUT /tests/{id}/points/ — ommaviy: {items:[{question_id, points}]} yoki {ranges:[{from, to, points}]}
// (from/to — savol tartib raqami, 1 dan). Faqat draft (409 test_not_draft); 400 `answer_key_errors` | `invalid_points`.
export const saveTestPoints = (id, body) => client.put(`/tests/${id}/points/`, body).then((r) => r.data);
