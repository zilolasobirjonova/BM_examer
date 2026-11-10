import { describe, expect, it } from 'vitest';
import { applyRanges, buildPayload, DEFAULT_RANGES, initialAnswers, initialPoints, isPointsDirty, parsePointsCents, totalPoints } from './answerKey';

const qs = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, question_type: 'single', points: 1, choices: [{ id: (i + 1) * 10, is_correct: false }] }));

describe('ball yordamchilari', () => {
  it('parsePointsCents: vergul, kasr, chegaralar', () => {
    expect(parsePointsCents('1,2')).toBe(120);
    expect(parsePointsCents('0.1')).toBe(10);
    expect(parsePointsCents(100)).toBe(10000);
    for (const bad of ['0', '0.05', '100.5', '1.234', 'abc', '', '-1', '1e3']) expect(parsePointsCents(bad)).toBeNull();
  });

  it('olimpiada oraliqlari 30 savolda jami 50', () => {
    const { points, error } = applyRanges(qs, initialPoints(qs), DEFAULT_RANGES);
    expect(error).toBe('');
    expect(totalPoints(qs, points).total).toBe(50);
    expect([points[1], points[10], points[11], points[20], points[21], points[30]]).toEqual(['1.2', '1.2', '1.8', '1.8', '2', '2']);
  });

  it("notogri oraliq/ball hech narsani o'zgartirmaydi", () => {
    const cur = initialPoints(qs);
    expect(applyRanges(qs, cur, [{ from: '5', to: '2', points: '1' }])).toEqual({ points: cur, error: 'range' });
    expect(applyRanges(qs, cur, [{ from: '1', to: '2', points: '0' }])).toEqual({ points: cur, error: 'points' });
  });

  it("buildPayload: ball faqat o'zgarganda; javobsiz savol uchun faqat ball", () => {
    const init = initialPoints(qs);
    const next = { ...init, 2: '1.5' };
    const answers = initialAnswers(qs);
    expect(buildPayload(qs, answers, next, init)).toEqual([{ question_id: 2, points: 1.5 }]);
    expect(buildPayload(qs, answers)).toEqual([]);
    expect(isPointsDirty(init, init)).toBe(false);
    expect(isPointsDirty(init, next)).toBe(true);
    expect(isPointsDirty(init, { ...init, 3: '' })).toBe(true);
  });
});
