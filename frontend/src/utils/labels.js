// Backend enum qiymatlari -> o'zbekcha yorliq va Badge varianti.

export const STATUS_LABELS = Object.freeze({ draft: 'Qoralama', active: 'Faol', completed: 'Yakunlangan' });
export const STATUS_VARIANTS = Object.freeze({ draft: 'warning', active: 'success', completed: 'info' });

export const DIFFICULTY_LABELS = Object.freeze({ easy: 'Oson', medium: "O'rtacha", hard: 'Qiyin' });
export const DIFFICULTY_VARIANTS = Object.freeze({ easy: 'success', medium: 'warning', hard: 'danger' });

export const QUESTION_TYPE_LABELS = Object.freeze({
  single: 'Bitta javob',
  multiple: "Ko'p javobli",
  true_false: "To'g'ri / Noto'g'ri",
});

export const SHOW_RESULTS_LABELS = Object.freeze({
  score_only: 'Faqat ball',
  correct_answers: "To'g'ri javoblar",
  detailed: 'Batafsil',
});

// O'qituvchi formasida har bir variant ostida ko'rsatiladigan tavsif.
export const SHOW_RESULTS_DESCRIPTIONS = Object.freeze({
  score_only: "O'quvchi faqat ball va foizini ko'radi.",
  correct_answers: "Ball va to'g'ri javoblar ko'rsatiladi.",
  detailed: "Har bir savol bo'yicha batafsil tahlil: o'quvchi javobi va to'g'ri javob.",
});

export const ROLE_VARIANTS = Object.freeze({ admin: 'danger', teacher: 'info', student: 'primary' });

export const TEACHER_REQUEST_LABELS = Object.freeze({ pending: "So'rov: kutilmoqda", rejected: "So'rov: rad etilgan" });
export const TEACHER_REQUEST_VARIANTS = Object.freeze({ pending: 'warning', rejected: 'danger' });

export const label = (map, key) => map[key] || key || '—';

/** To'liq ism yoki (bo'sh bo'lsa) username. */
export function fullName(user) {
  if (!user) return '';
  return `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username || '';
}

/** Soniyalar -> "5 daq 12 s" (natijalar jadvali uchun qisqa ko'rinish). */
export function formatSeconds(total) {
  if (total == null) return '—';
  const s = Math.max(0, Math.floor(Number(total) || 0));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m} daq ${sec} s` : `${sec} s`;
}

/** 83.333 -> "83.3%" */
export function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${Math.round(n * 10) / 10}%`;
}
