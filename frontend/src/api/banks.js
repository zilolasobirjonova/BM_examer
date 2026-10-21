import client from './client';
import { get } from './http';

// Savol banklari. Teacher faqat O'Z banklarini ko'radi (boshqasiniki 404), admin hammasini.
// Bank: {id, name, subject, subject_name, created_by, questions_count, created_at}.
export const listBanks = (params, opts) => get('/question-banks/', params, opts);
export const getBank = (id, opts) => get(`/question-banks/${id}/`, undefined, opts);
export const createBank = (data) => client.post('/question-banks/', data).then((r) => r.data);
// PATCH: faqat o'zgargan maydonlar (name, subject).
export const updateBank = (id, data) => client.patch(`/question-banks/${id}/`, data).then((r) => r.data);
// Bank va uning BARCHA savollari o'chadi (CASCADE).
export const deleteBank = (id) => client.delete(`/question-banks/${id}/`).then((r) => r.data);

// Bank savollari (sahifalangan; params: page, page_size, search, question_type, difficulty).
export const listBankQuestions = (id, params, opts) => get(`/question-banks/${id}/questions/`, params, opts);
// Savol yaratish: testdagi bilan bir xil qoidalar (api/questions.js izohiga qarang).
export const createBankQuestion = (bankId, data) => client.post(`/question-banks/${bankId}/questions/`, data).then((r) => r.data);

// Bank savollarini testga NUSXALAYDI (faqat DRAFT testga: aks holda 409 test_not_draft).
// questionIds berilmasa — bankdagi hammasi. Javob: {added, question_ids}.
export const addBankToTest = (bankId, { testId, questionIds }) =>
  client.post(`/question-banks/${bankId}/add-to-test/`, { test_id: testId, ...(questionIds ? { question_ids: questionIds } : {}) }).then((r) => r.data);

// Bank savollari tartibi: bankning BARCHA savol id'lari permutatsiyasi (400 invalid_order); draft cheklovi yo'q. Javob {order:[...]}.
export const reorderBankQuestions = (bankId, order) => client.post(`/question-banks/${bankId}/questions/reorder/`, { order }).then((r) => r.data);
