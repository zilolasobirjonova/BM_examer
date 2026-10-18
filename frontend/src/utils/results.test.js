import { describe, expect, it } from 'vitest';
import { apiError } from '../test/renderPage';
import { bucketIndex, exportErrorMessage, formatScore, percentOrDash, percentTone, scoreDistribution } from './results';

describe('bucketIndex / scoreDistribution (backend /results/stats/ bilan bir xil chegaralar)', () => {
  it.each([
    [0, 0], [19.99, 0], [20, 1], [39.9, 1], [40, 2], [59.99, 2], [60, 3], [79.99, 3], [80, 4], [100, 4],
  ])('%s%% -> %s-oraliq', (p, i) => expect(bucketIndex(p)).toBe(i));

  it('yaroqsiz qiymat 0-oraliqqa', () => {
    expect(bucketIndex(null)).toBe(0);
    expect(bucketIndex('abc')).toBe(0);
  });

  it('5 ta oraliq, nomlar % bilan, yig‘indisi urinishlar soniga teng', () => {
    const d = scoreDistribution([{ percentage: 10 }, { percentage: 85 }, { percentage: 100 }, { percentage: 50 }]);
    expect(d.map((x) => x.name)).toEqual(['0-20%', '20-40%', '40-60%', '60-80%', '80-100%']);
    expect(d.map((x) => x.value)).toEqual([1, 0, 1, 0, 2]);
    expect(scoreDistribution(undefined).every((x) => x.value === 0)).toBe(true);
  });
});

describe('format yordamchilari', () => {
  it('formatScore', () => {
    expect(formatScore(12)).toBe('12');
    expect(formatScore(7.3333)).toBe('7.33');
    expect(formatScore('x')).toBe('—');
  });
  it('percentOrDash: urinish yo‘q -> "—"', () => {
    expect(percentOrDash(0, 0)).toBe('—');
    expect(percentOrDash(66.666, 3)).toBe('66.7%');
    expect(percentOrDash(0, 2)).toBe('0%');
  });
  it('percentTone', () => {
    expect([90, 60, 35, 5].map(percentTone)).toEqual(['success', 'info', 'warning', 'danger']);
  });
  it('exportErrorMessage: 404 va 429', () => {
    expect(exportErrorMessage(apiError(404, { detail: 'x' }))).toMatch(/tegishli emas/);
    expect(exportErrorMessage(apiError(429, {}, { 'retry-after': '12' }))).toMatch(/12 soniya/);
  });
});
