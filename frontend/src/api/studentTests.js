import client from './client';
import { get } from './http';

// O'quvchi (student) uchun test API'si. Backend kontrakti: backend/apps/tests_app/views.py.
//  - Student ro'yxati faqat status=active testlarni qaytaradi; savollar YO'Q; `my_attempts_count` — tugallangan urinishlar.
//  - start: 201 (yangi urinish) yoki 200 (tugallanmagan urinish bor -> resume). Savol/variant tartibi serverdan keladi.
//  - save-answer: bo'sh `selected_choices` (yoki bo'sh `text_answer`) = javobni o'chirish; idempotent.
//  - qisqa javob savoli (question_type='short_answer'): variantlari yo'q, javob `text_answer` (<=200 belgi); start javobida
//    `saved_text_answers` ({qid: matn}); to'g'ri javoblar (accepted_answers) test jarayonida HECH QACHON kelmaydi.
//  - submit: bir marta; `answers` (xavfsizlik to'ri) faqat vaqt (grace bilan) ichida hisobga olinadi.

export const listStudentTests = (params, opts) => get('/tests/', params, opts);
export const getStudentTest = (id, opts) => get(`/tests/${id}/`, undefined, opts);
// Kod katta-kichik harfga sezgir emas. Topilmasa (yoki draft/completed, begona sinf, mos kelmagan sinf darajasi) 404 not_found
// (matn: "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas.").
export const getTestByCode = (code, opts) => get(`/tests/by-code/${encodeURIComponent(code)}/`, undefined, opts);

// start: javob statusi (201/200) kerak emas — `attempt.resumed` bor.
export const startTest = (id, { signal } = {}) => client.post(`/tests/${id}/start/`, undefined, { signal }).then((r) => r.data);

// Avto-saqlash tez-tez va parallel ketadi: qisqaroq timeout (hang bo'lgan so'rov navbatni uzoq tutmasin).
export const SAVE_TIMEOUT_MS = 15000;
// `value`: variant id'lari massivi YOKI yozilgan matn (string, qisqa javob savoli -> text_answer).
export const saveAnswer = (id, questionId, value, { signal } = {}) => {
  const body = typeof value === 'string' ? { question_id: questionId, text_answer: value } : { question_id: questionId, selected_choices: value };
  return client.post(`/tests/${id}/save-answer/`, body, { signal, timeout: SAVE_TIMEOUT_MS }).then((r) => r.data);
};

// Oynadan chiqish hodisasi (Bosqich 12b). 200: {tab_switches, limit, remaining, auto_submitted:false} yoki limitga yetganda
// {detail, tab_switches, limit, remaining:0, auto_submitted:true, result:{...submit javobi, submit_reason:'leave_limit'}} (server urinishni yakunlaydi).
// Xatolar: 400 already_submitted / no_active_attempt, 409 test_not_active / attempt_taken_over.
export const registerTabSwitch = (id, { signal } = {}) =>
  client.post(`/tests/${id}/tab-switch/`, undefined, { signal, timeout: SAVE_TIMEOUT_MS }).then((r) => r.data);

// body: { answers?: [{question_id, selected_choices} | {question_id, text_answer}], tab_switches?: number }
export const submitTest = (id, body = {}, { signal } = {}) => client.post(`/tests/${id}/submit/`, body, { signal }).then((r) => r.data);
