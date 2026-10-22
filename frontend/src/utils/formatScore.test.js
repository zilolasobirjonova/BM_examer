import { describe, expect, it } from 'vitest';
import { formatPoints, formatScore, parsePoints, sumPoints } from './formatScore';

describe('formatPoints', () => {
  it.each([
    [0.9, '0.9'],
    [1.5, '1.5'],
    [2.6, '2.6'],
    [50, '50'],
    [50.0, '50'],
    [37.6, '37.6'],
    [5.3, '5.3'],
    ['0.9', '0.9'],
    [0.1 + 0.2, '0.3'],
    [5.300000000000001, '5.3'],
    [7.3333, '7.33'],
    [0, '0'],
  ])('%j -> %s', (input, out) => {
    expect(formatPoints(input)).toBe(out);
  });
  it('yaroqsiz qiymat -> "—"', () => {
    expect(formatPoints(null)).toBe('—');
    expect(formatPoints(undefined)).toBe('—');
    expect(formatPoints('x')).toBe('—');
  });
});

describe('formatScore', () => {
  it('ball / maks', () => {
    expect(formatScore(37.6, 50)).toBe('37.6 / 50');
    expect(formatScore(0.1 + 0.2, 50.0)).toBe('0.3 / 50');
  });
  it('maks yo‘q bo‘lsa faqat ball', () => {
    expect(formatScore(5.3)).toBe('5.3');
  });
});

describe('sumPoints', () => {
  it('10x0.9 + 10x1.5 + 10x2.6 = 50 aniq (float xatosiz)', () => {
    const list = [...Array(10).fill(0.9), ...Array(10).fill(1.5), ...Array(10).fill(2.6)];
    expect(list.reduce((a, b) => a + b, 0)).not.toBe(50); // oddiy yig'indi shovqin beradi
    expect(sumPoints(list)).toBe(50);
  });
  it('3x0.9 + 2.6 = 5.3', () => {
    expect(sumPoints([0.9, 0.9, 0.9, 2.6])).toBe(5.3);
  });
  it('bo‘sh / yaroqsiz', () => {
    expect(sumPoints([])).toBe(0);
    expect(sumPoints(undefined)).toBe(0);
    expect(sumPoints([1, 'x', 2])).toBe(3);
  });
});

describe('parsePoints', () => {
  it.each([
    ['0,9', 0.9],
    ['0.9', 0.9],
    ['1', 1],
    ['2.5', 2.5],
    ['100', 100],
    ['0.1', 0.1],
    [' 1,50 ', 1.5],
  ])('%j -> %s', (input, value) => {
    expect(parsePoints(input)).toEqual({ value, error: '' });
  });
  it.each([['0.05'], ['0'], ['101'], ['2.555'], [''], ['abc'], ['1e5'], ['-1'], ['1,2,3']])('%j -> xato', (input) => {
    const r = parsePoints(input);
    expect(r.value).toBeNull();
    expect(r.error).not.toBe('');
  });
  it('xato matnlari o‘zbekcha', () => {
    expect(parsePoints('0.05').error).toMatch(/0\.1 dan 100 gacha/);
    expect(parsePoints('2.555').error).toMatch(/ko'pi bilan 2 ta kasr/);
  });
});
