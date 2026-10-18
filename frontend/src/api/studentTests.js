import client from './client';
import { get } from './http';

// O'quvchi (student) uchun test API'si. Backend kontrakti: backend/apps/tests_app/views.py.
//  - Student ro'yxati faqat status=active testlarni qaytaradi; savollar YO'Q; `my_attempts_count` — tugallangan urinishlar.
//  - start: 201 (yangi urinish) yoki 200 (tugallanmagan urinish bor -> resume). Savol/variant tartibi serverdan keladi.
//  - save-answer: bo'sh `selected_choices` = javobni o'chirish; idempotent.
//  - submit: bir marta; `answers` (xavfsizlik to'ri) faqat vaqt (grace bilan) ichida hisobga olinadi.

export const listStudentTests = (params, opts) => get('/tests/', params, opts);
export const getStudentTest = (id, opts) => get(`/tests/${id}/`, undefined, opts);
// Kod katta-kichik harfga sezgir emas. Topilmasa (yoki draft/completed) 404.
export const getTestByCode = (code, opts) => get(`/tests/by-code/${encodeURIComponent(code)}/`, undefined, opts);

// start: javob statusi (201/200) kerak emas — `attempt.resumed` bor.
export const startTest = (id, { signal } = {}) => client.post(`/tests/${id}/start/`, undefined, { signal }).then((r) => r.data);

// Avto-saqlash tez-tez va parallel ketadi: qisqaroq timeout (hang bo'lgan so'rov navbatni uzoq tutmasin).
export const SAVE_TIMEOUT_MS = 15000;
export const saveAnswer = (id, questionId, selectedChoices, { signal } = {}) =>
  client
    .post(`/tests/${id}/save-answer/`, { question_id: questionId, selected_choices: selectedChoices }, { signal, timeout: SAVE_TIMEOUT_MS })
    .then((r) => r.data);

export const registerTabSwitch = (id, { signal } = {}) =>
  client.post(`/tests/${id}/tab-switch/`, undefined, { signal, timeout: SAVE_TIMEOUT_MS }).then((r) => r.data);

// body: { answers?: [{question_id, selected_choices}], tab_switches?: number }
export const submitTest = (id, body = {}, { signal } = {}) => client.post(`/tests/${id}/submit/`, body, { signal }).then((r) => r.data);
