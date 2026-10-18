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
    label: unlimited ? `${used} / cheksiz` : `${used} / ${max}`,
  };
}

/** "O'quvchi nimani ko'radi" — tushuntirish (qoida backend `answers_revealed` bilan mos). */
export function showResultsRule(test) {
  const level = test?.show_results;
  const unlimited = !Number(test?.max_attempts);
  const when = unlimited ? "test o'qituvchi tomonidan yakunlangach" : "urinishlaringiz tugagach yoki test yakunlangach";
  if (level === 'correct_answers') return `Natijangiz (ball va foiz) darhol ko'rsatiladi. To'g'ri javoblar ${when} ochiladi.`;
  if (level === 'detailed') return `Natijangiz (ball va foiz) darhol ko'rsatiladi. Har bir savol bo'yicha batafsil tahlil ${when} ochiladi.`;
  return "Faqat ball va foiz ko'rsatiladi (to'g'ri javoblar ko'rsatilmaydi).";
}

/** Natija sahifasi uchun qulf sababi (backend `reveal_condition`). */
export function revealConditionText(code) {
  if (code === 'attempts_exhausted_or_test_completed') {
    return "To'g'ri javoblar urinishlaringiz tugagach yoki o'qituvchi testni yakunlagach ochiladi.";
  }
  return "To'g'ri javoblar hozircha yopiq.";
}

/** Davomiylik: 90 -> "1 soat 30 daqiqa", 45 -> "45 daqiqa". */
export function formatMinutes(minutes) {
  const m = Number(minutes) || 0;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${m} daqiqa`;
  return rest ? `${h} soat ${rest} daqiqa` : `${h} soat`;
}
