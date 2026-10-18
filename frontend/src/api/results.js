import { get } from './http';

export const getResultsStats = (opts) => get('/results/stats/', undefined, opts);
// Admin ko'rinishi: reyting maskalanmagan.
export const getTestResults = (testId, params, opts) => get(`/results/test/${testId}/`, params, opts);

// KONTRAKT (student sahifalari — Bosqich 6, hozir UI yo'q):
//  - Student natija javoblari (submit, GET /results/attempt/{id}/, GET /results/my/) da:
//      answers_locked: boolean        — javoblar qulflangan (test hali yakunlanmagan va h.k.)
//      reveal_condition: string       — qulf nima uchun/qachon ochilishi
//      configured_show_results: enum  — o'qituvchi sozlagan ('score_only' | 'correct_answers' | 'detailed')
//    answers_locked=true bo'lsa backend faqat score_only ma'lumotini beradi (to'g'ri javoblar yuborilmaydi).
//  - Reyting student uchun: boshqalar maskalangan (ism 'A. K.', login 'a***'), faqat is_me=true qator to'liq.
//  - save-answer / submit / tab-switch tugagan testda 409 test_not_active; /tests/{id}/complete/ javobida closed_attempts.
