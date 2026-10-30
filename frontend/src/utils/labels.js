// Backend enum qiymatlari -> tilga mos yorliq (tarjima kalitlari, o'qilganda joriy tilda) va Badge varianti.
import { lazyLabels, translate } from '../i18n/core';

export const STATUS_LABELS = lazyLabels('common.labels.status', ['draft', 'active', 'completed']);
export const STATUS_VARIANTS = Object.freeze({ draft: 'warning', active: 'success', completed: 'info' });

export const DIFFICULTY_LABELS = lazyLabels('common.labels.difficulty', ['easy', 'medium', 'hard']);
export const DIFFICULTY_VARIANTS = Object.freeze({ easy: 'success', medium: 'warning', hard: 'danger' });

export const QUESTION_TYPE_LABELS = lazyLabels('common.labels.questionType', ['single', 'multiple', 'true_false', 'short_answer']);

export const SHOW_RESULTS_LABELS = lazyLabels('common.labels.showResults', ['score_only', 'correct_answers', 'detailed']);

// O'qituvchi formasida har bir variant ostida ko'rsatiladigan tavsif.
export const SHOW_RESULTS_DESCRIPTIONS = lazyLabels('common.labels.showResultsDesc', ['score_only', 'correct_answers', 'detailed']);

export const ROLE_VARIANTS = Object.freeze({ admin: 'danger', teacher: 'info', student: 'primary' });

export const TEACHER_REQUEST_LABELS = lazyLabels('common.labels.teacherRequest', ['pending', 'rejected']);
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
  return m > 0 ? translate('format.minSec', { m, s: sec }) : translate('format.sec', { s: sec });
}

/** 83.333 -> "83.3%" */
export function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${Math.round(n * 10) / 10}%`;
}
