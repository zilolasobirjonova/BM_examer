import { get } from './http';

export const getResultsStats = (opts) => get('/results/stats/', undefined, opts);
// Teacher (faqat o'z testi) va admin: reyting maskalanmagan. Javob: {count, results[], test, summary}.
// params: page, page_size (<=200), search (o'quvchi login/ism), ordering (percentage|score|finished_at|attempt_number|duration, '-' bilan kamayish).
export const getTestResults = (testId, params, opts) => get(`/results/test/${testId}/`, params, opts);
// Bitta urinish (teacher/admin uchun DOIM batafsil: savollar, variantlar, tanlangan/to'g'ri). Boshqa o'qituvchiniki 404.
export const getAttemptResult = (attemptId, opts) => get(`/results/attempt/${attemptId}/`, undefined, opts);
// Eksport: GET ...?format=pdf|xlsx (blob) — api/download.js `downloadFile` bilan.
export const resultsExportUrl = (testId) => `/results/test/${testId}/export/`;

// Student: o'z tugallangan urinishlari (paginated; `?page_size=`, `ordering=-finished_at|percentage|score`, `test=`, `search=`).
// Maydonlar: id, test, test_title, test_code, subject_name, attempt_number, started_at, finished_at, duration_seconds,
// score, max_score, percentage, total_questions, correct_answers (faqat ochiq bo'lsa), answers_locked, reveal_condition.
export const getMyResults = (params, opts) => get('/results/my/', params, opts);
// Student o'z urinishini ham `getAttemptResult` bilan oladi (tugallanmagan bo'lsa 403 attempt_not_completed, boshqaniki 404).

// KONTRAKT (student sahifalari — Bosqich 6, hozir UI yo'q):
//  - Student natija javoblari (submit, GET /results/attempt/{id}/, GET /results/my/) da:
//      answers_locked: boolean        — javoblar qulflangan (test hali yakunlanmagan va h.k.)
//      reveal_condition: string       — qulf nima uchun/qachon ochilishi
//      configured_show_results: enum  — o'qituvchi sozlagan ('score_only' | 'correct_answers' | 'detailed')
//    answers_locked=true bo'lsa backend faqat score_only ma'lumotini beradi (to'g'ri javoblar yuborilmaydi).
//  - Reyting student uchun: boshqalar maskalangan (ism 'A. K.', login 'a***'), faqat is_me=true qator to'liq.
//  - save-answer / submit / tab-switch tugagan testda 409 test_not_active; /tests/{id}/complete/ javobida closed_attempts.
