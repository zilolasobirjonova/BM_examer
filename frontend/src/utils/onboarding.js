import { translate } from '../i18n/core';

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
 *  1) tizimda sinf bor  2) sinflarda kamida bitta o'quvchi  3) kamida bitta test  4) kamida bitta faol/yakunlangan test.
 * Sinflarni va a'zolarni faqat administrator boshqaradi: o'qituvchi uchun 1-2 qadam "mavjud sinflarni ko'rish" bo'lib,
 * HAMMA sinflar hisobga olinadi.
 */
export function onboardingSteps({ classes, tests }) {
  const all = classes?.results ?? [];
  const classCount = classes?.count ?? all.length;
  const students = all.reduce((n, c) => n + (Number(c.students_count) || 0), 0);
  const total = tests?.total ?? 0;
  const live = (tests?.active ?? 0) + (tests?.completed ?? 0);
  const step = (id, done, to) => ({
    id,
    title: translate(`teacher.onboarding.steps.${id}.title`),
    text: translate(`teacher.onboarding.steps.${id}.text`),
    done,
    to,
    cta: translate(`teacher.onboarding.steps.${id}.cta`),
  });
  return [
    step('class', classCount > 0, '/teacher/classes'),
    step('students', students > 0, '/teacher/classes'),
    step('test', total > 0, '/teacher/tests/new'),
    step('activate', live > 0, '/teacher/tests?status=draft'),
  ];
}
