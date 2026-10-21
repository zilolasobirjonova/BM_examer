const DISMISS_PREFIX = 'bm:onboarding-dismissed:';

export function isOnboardingDismissed(userId) {
  try {
    return localStorage.getItem(`${DISMISS_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}
export function rememberDismiss(userId) {
  try {
    localStorage.setItem(`${DISMISS_PREFIX}${userId}`, '1');
  } catch {
    /* storage yo'q: faqat joriy ko'rinishda yopiladi */
  }
}

/**
 * Qadamlar holati mavjud ma'lumotlardan (qo'shimcha so'rov: faqat sinflar ro'yxati):
 *  1) sinf yaratilgan  2) sinflarda kamida bitta o'quvchi  3) kamida bitta test  4) kamida bitta faol/yakunlangan test.
 */
export function onboardingSteps({ classes, tests }) {
  const classCount = classes?.count ?? 0;
  const students = (classes?.results ?? []).reduce((n, c) => n + (Number(c.students_count) || 0), 0);
  const total = tests?.total ?? 0;
  const live = (tests?.active ?? 0) + (tests?.completed ?? 0);
  return [
    { id: 'class', title: 'Sinf yarating', text: "O'quvchilarni guruhlash va testni faqat ularga ochish uchun.", done: classCount > 0, to: '/teacher/classes', cta: 'Sinflar' },
    {
      id: 'students',
      title: "O'quvchilarni qo'shing",
      text: "Sinf sahifasida login bo'yicha yoki fayldan (ommaviy) qo'shing.",
      done: students > 0,
      to: '/teacher/classes',
      cta: "O'quvchi qo'shish",
    },
    { id: 'test', title: 'Test yarating', text: 'Nom, fan, davomiylik va savollar — test kodi avtomatik beriladi.', done: total > 0, to: '/teacher/tests/new', cta: 'Test yaratish' },
    {
      id: 'activate',
      title: 'Testni faollashtiring / tayinlang',
      text: "Testni faollashtiring va sinflarga tayinlang yoki kodni ulashing.",
      done: live > 0,
      to: '/teacher/tests?status=draft',
      cta: 'Testlarim',
    },
  ];
}

