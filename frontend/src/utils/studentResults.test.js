import { describe, expect, it } from 'vitest';
import {
  CHART_MAX_POINTS,
  answersState,
  lockInfo,
  neighbours,
  progressPoints,
  progressSummary,
  rankLabel,
  safeOrdering,
  safeTestId,
  summarize,
  testOptionsFrom,
} from './studentResults';

const R = (id, extra = {}) => ({ id, test: 1, test_title: 'Algebra', attempt_number: id, percentage: 50, finished_at: `2026-01-${String(id).padStart(2, '0')}T10:00:00Z`, ...extra });

describe('safeOrdering / safeTestId', () => {
  it('ruxsat etilgan tartib saqlanadi, noma‘lum -> standart', () => {
    expect(safeOrdering('percentage')).toBe('percentage');
    expect(safeOrdering('-score')).toBe('-score');
    expect(safeOrdering('hack')).toBe('-finished_at');
    expect(safeOrdering(undefined)).toBe('-finished_at');
  });
  it('test id faqat musbat butun son', () => {
    expect(safeTestId('12')).toBe('12');
    expect(safeTestId('0')).toBe('');
    expect(safeTestId('abc')).toBe('');
    expect(safeTestId('1;drop')).toBe('');
    expect(safeTestId('')).toBe('');
  });
});

describe('answersState', () => {
  it('locked / open / score_only', () => {
    expect(answersState({ answers_locked: true })).toBe('locked');
    expect(answersState({ answers_locked: true, correct_answers: 3 })).toBe('locked');
    expect(answersState({ answers_locked: false, correct_answers: 0 })).toBe('open');
    expect(answersState({ answers_locked: false })).toBe('score_only');
  });
});

describe('testOptionsFrom', () => {
  it('takrorlarsiz va nom bo‘yicha tartiblangan', () => {
    const out = testOptionsFrom([R(1, { test: 2, test_title: 'Fizika' }), R(2, { test: 1, test_title: 'Algebra' }), R(3, { test: 2, test_title: 'Fizika' })]);
    expect(out).toEqual([
      { test: 1, test_title: 'Algebra' },
      { test: 2, test_title: 'Fizika' },
    ]);
    expect(testOptionsFrom(undefined)).toEqual([]);
  });
});

describe('summarize', () => {
  it('bo‘sh ro‘yxat -> null (jami son saqlanadi)', () => {
    expect(summarize([], 0)).toEqual({ attempts: 0, average: null, best: null });
  });
  it('o‘rtacha va eng yaxshi', () => {
    const s = summarize([R(1, { percentage: 40 }), R(2, { percentage: 90 }), R(3, { percentage: 80 })], 7);
    expect(s.attempts).toBe(7);
    expect(s.average).toBeCloseTo(70);
    expect(s.best.id).toBe(2);
  });
});

describe('progressPoints', () => {
  it('vaqt bo‘yicha o‘sish tartibi (kelish tartibidan qat‘i nazar)', () => {
    const { points, truncated } = progressPoints([R(3), R(1), R(2)]);
    expect(points.map((p) => p.id)).toEqual([1, 2, 3]);
    expect(truncated).toBe(false);
  });
  it('50 tadan ko‘pida faqat so‘nggi 50 ta', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, test: 1, test_title: 'T', attempt_number: i + 1, percentage: i % 100, finished_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }));
    const { points, truncated, total } = progressPoints(many);
    expect(points).toHaveLength(CHART_MAX_POINTS);
    expect(points[0].id).toBe(71);
    expect(points.at(-1).id).toBe(120);
    expect(truncated).toBe(true);
    expect(total).toBe(120);
  });
  it('o‘q yorlig‘i: turli kunlarda DD.MM, bir kunda HH:MM', () => {
    const days = progressPoints([R(1), R(2)]).points;
    expect(days.map((p) => p.name)).toEqual(['01.01', '02.01']);
    const a = { id: 1, test: 1, test_title: 'T', attempt_number: 1, percentage: 1, finished_at: '2026-01-05T10:07:00' };
    const b = { ...a, id: 2, finished_at: '2026-01-05T11:30:00' };
    expect(progressPoints([a, b]).points.map((p) => p.name)).toEqual(['10:07', '11:30']);
  });
  it('foiz 1 xona aniqlikda, summary matni qiymatlarni o‘z ichiga oladi', () => {
    const { points } = progressPoints([R(1, { percentage: 66.666 }), R(2, { percentage: 100 })]);
    expect(points[0].percentage).toBe(66.7);
    expect(progressSummary(points)).toContain('66.7%');
    expect(progressSummary(points)).toContain('2 ta urinish');
    expect(progressSummary([])).toContain("yo'q");
  });
});

describe('lockInfo', () => {
  it('ma‘lumot yo‘q -> known:false (taxmin yo‘q)', () => {
    expect(lockInfo(null)).toEqual({ known: false });
    expect(lockInfo({ title: 'x' })).toEqual({ known: false });
  });
  it('cheksiz va cheklangan', () => {
    expect(lockInfo({ max_attempts: 0, my_attempts_count: 4 })).toMatchObject({ known: true, unlimited: true, remaining: null, exhausted: false });
    expect(lockInfo({ max_attempts: 3, my_attempts_count: 1 })).toMatchObject({ unlimited: false, remaining: 2, exhausted: false, used: 1, max: 3 });
    expect(lockInfo({ max_attempts: 2, my_attempts_count: 2 })).toMatchObject({ remaining: 0, exhausted: true });
  });
});

describe('neighbours / rankLabel', () => {
  it('oldingi va keyingi urinish', () => {
    const list = [R(3), R(1), R(2)];
    expect(neighbours(list, 2)).toMatchObject({ total: 3, index: 1 });
    expect(neighbours(list, 2).prev.id).toBe(1);
    expect(neighbours(list, 2).next.id).toBe(3);
    expect(neighbours(list, 1).prev).toBeNull();
    expect(neighbours(list, '3').next).toBeNull();
    expect(neighbours(list, 99).index).toBe(-1);
  });
  it('rankLabel', () => {
    expect(rankLabel(2)).toBe("2-o'rin");
  });
});
