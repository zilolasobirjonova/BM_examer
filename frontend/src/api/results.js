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

// Reyting: GET /results/leaderboard/{testId}/?page= — paginated, har o'quvchining ENG YAXSHI urinishi.
// Qatorlar: rank, student, username, score, percentage, duration_seconds, attempt_number, is_me; javobda `test: {id,title,test_code}`.
// Student: faqat o'zi kamida bitta urinishni tugatgan va draft bo'lmagan test uchun (aks holda 404); boshqalarning
// ismi/logini backend'da maskalangan ("A. K." / "a***") — mijoz ularni o'zgartirmaydi.
export const getLeaderboard = (testId, params, opts) => get(`/results/leaderboard/${testId}/`, params, opts);

// KONTRAKT (student natija javoblari):
//  - answers_locked: boolean        — to'g'ri javoblar qulflangan (test yakunlanmagan VA urinish limiti tugamagan)
//  - reveal_condition: string       — faqat qulflangan bo'lsa ('attempts_exhausted_or_test_completed')
//  - configured_show_results: enum  — o'qituvchi sozlagan; `show_results` — HAQIQATAN qaytarilgan daraja
//    answers_locked=true bo'lsa backend faqat score_only ma'lumotini beradi (to'g'ri javoblar yuborilmaydi).
//  - /results/my/ da `max_attempts`/`show_results` YO'Q: limit haqida ma'lumot `getStudentTest` (faqat faol test) dan olinadi.
//  - tab_switches student'ga berilmaydi (faqat teacher/admin).
//  - save-answer / submit / tab-switch tugagan testda 409 test_not_active; /tests/{id}/complete/ javobida closed_attempts.

// Savollar tahlili (Bosqich 10b; teacher — o'z testi, admin — hammasi). Faqat TUGALLANGAN urinishlar.
// params: class (id; noto'g'ri bo'lsa 400 invalid_class), ordering ('-error_rate' (default) | 'error_rate' | 'order'; aks holda 400 invalid_ordering).
// Javob: {test:{id,title,test_code}, attempts, students, questions:[{question_id, order, question_type, text (<=200), points,
//   answered_count, skipped_count, correct_count, wrong_count, error_rate (0-100 | null), avg_points,
//   wrong_choices:[{choice_id,text,count}] (top 3), difficulty_label ('hard' >=60 | 'medium' 30-60 | 'easy' | null)}]}.
export const getQuestionsStats = (testId, params, opts) => get(`/results/test/${testId}/questions-stats/`, params, opts);

// Qurilma nazorati (staff): natijalar qatorida `device_switches` (urinish boshqa qurilmaga necha marta ko'chirilgan) va
// attempt detail'da ham shu maydon. O'quvchiga berilmaydi. Bu — signal, qat'iy dalil EMAS (header mijoz tomonidan beriladi).
