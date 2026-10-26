import { translate } from '../i18n/core';

// O'quvchi sahifalari uchun yordamchilar (urinishlar, natija ko'rsatish qoidalari).

/**
 * Urinishlar holati (FAQAT TAXMIN: oxirgi so'z backend'da — start 403 max_attempts_reached berishi mumkin).
 * `my_attempts_count` faqat TUGALLANGAN urinishlarni sanaydi; ochiq urinish hisobga kirmaydi (uni davom ettirish mumkin).
 */
export function attemptsInfo(test) {
  const used = Number(test?.my_attempts_count) || 0;
  const max = Number(test?.max_attempts) || 0;
  const unlimited = max === 0;
  return {
    used,
    max,
    unlimited,
    exhausted: !unlimited && used >= max,
    remaining: unlimited ? null : Math.max(0, max - used),
    label: unlimited ? translate('student.card.attemptsUnlimited', { used }) : `${used} / ${max}`,
  };
}

/** "O'quvchi nimani ko'radi" — tushuntirish (qoida backend `answers_revealed` bilan mos). */
export function showResultsRule(test) {
  const level = test?.show_results;
  const unlimited = !Number(test?.max_attempts);
  const when = translate(unlimited ? 'student.rule.whenUnlimited' : 'student.rule.whenLimited');
  if (level === 'correct_answers') return translate('student.rule.correctAnswers', { when });
  if (level === 'detailed') return translate('student.rule.detailed', { when });
  return translate('student.rule.scoreOnly');
}

/** Natija sahifasi uchun qulf sababi (backend `reveal_condition`). */
export function revealConditionText(code) {
  if (code === 'attempts_exhausted_or_test_completed') {
    return translate('student.locked.reasonAttempts');
  }
  return translate('student.locked.reasonDefault');
}

/** Davomiylik: 90 -> "1 soat 30 daqiqa", 45 -> "45 daqiqa". */
export function formatMinutes(minutes) {
  const m = Number(minutes) || 0;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return translate('student.duration.minutes', { count: m });
  return rest ? translate('student.duration.hoursMinutes', { hours: h, minutes: rest }) : translate('student.duration.hours', { count: h });
}
