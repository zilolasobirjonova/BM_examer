import client, { UPLOAD_TIMEOUT_MS } from './client';

// Savollarni o'zgartirish FAQAT draft testda (aks holda 409 test_not_draft).
// Savol: question_type (single|multiple|true_false), text, has_formula, difficulty, points (1..100), order?,
// choices [{text, is_correct, order?}] (2..6). Savol turi o'zgarsa choices ham yuborilishi shart.
export const createQuestion = (testId, data) => client.post(`/tests/${testId}/questions/`, data).then((r) => r.data);
export const updateQuestion = (id, data) => client.patch(`/questions/${id}/`, data).then((r) => r.data);
export const deleteQuestion = (id) => client.delete(`/questions/${id}/`).then((r) => r.data);

// Rasm: multipart, maydon `image` (JPEG/PNG/GIF/WEBP, <= 5 MB). Javob — yangilangan savol.
export function uploadQuestionImage(id, file) {
  const form = new FormData();
  form.append('image', file);
  return client.post(`/questions/${id}/image/`, form, { timeout: UPLOAD_TIMEOUT_MS }).then((r) => r.data);
}
export const deleteQuestionImage = (id) => client.delete(`/questions/${id}/image/`).then((r) => r.data);

// Excel import: multipart `file` (.xlsx, <= 5 MB) + `test_id`. Hammasi atomik; xato bo'lsa 400 import_errors
// {errors:[{row, errors:[..]}]}; 400 invalid_file; 429 throttled (10/min). Javob: {created, question_ids}.
export function importQuestions(testId, file) {
  const form = new FormData();
  form.append('file', file);
  form.append('test_id', String(testId));
  return client.post('/questions/import/', form, { timeout: UPLOAD_TIMEOUT_MS }).then((r) => r.data);
}

export const IMPORT_TEMPLATE_URL = '/questions/import/template/';

// Word import: multipart `file` (.docx, <= 5 MB). Test: POST /tests/{id}/questions/import-word/; bank: POST /questions/import-word/ + `bank_id`.
// Xato formati Excel bilan bir xil (400 import_errors {errors:[{row: savol tartib raqami, errors}]}). Rasmlar import qilinmaydi.
export function importQuestionsWord(testId, file) {
  const form = new FormData();
  form.append('file', file);
  return client.post(`/tests/${testId}/questions/import-word/`, form, { timeout: UPLOAD_TIMEOUT_MS }).then((r) => r.data);
}
export function importBankQuestionsWord(bankId, file) {
  const form = new FormData();
  form.append('file', file);
  form.append('bank_id', String(bankId));
  return client.post('/questions/import-word/', form, { timeout: UPLOAD_TIMEOUT_MS }).then((r) => r.data);
}
export const IMPORT_WORD_TEMPLATE_URL = '/questions/import-word/template/';
export const exportUrl = (testId) => `/questions/export/${testId}/`;

// --- Savol banki (Bosqich 5b). Bank savollarini tahrirlash/o'chirish/rasm — yuqoridagi funksiyalar (draft cheklovi YO'Q).
// Bankka Excel import: multipart `file` + `bank_id` (test_id bilan birga EMAS).
export function importBankQuestions(bankId, file) {
  const form = new FormData();
  form.append('file', file);
  form.append('bank_id', String(bankId));
  return client.post('/questions/import/', form, { timeout: UPLOAD_TIMEOUT_MS }).then((r) => r.data);
}

// Savolni (variantlari bilan) o'sha testning (faqat draft, aks holda 409 test_not_draft) yoki bankning OXIRIGA nusxalaydi. 201 + savol.
// Rasm fayli nusxalanmaydi — yangi savol o'sha faylga havola qiladi.
export const duplicateQuestion = (id) => client.post(`/questions/${id}/duplicate/`).then((r) => r.data);
