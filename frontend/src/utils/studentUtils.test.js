import { beforeEach, describe, expect, it } from 'vitest';
import { bodyToCode, normalizeCodeBody, validateCodeBody } from './testCode';
import { attemptsInfo, formatMinutes, revealConditionText, showResultsRule } from './studentTests';
import { buildSession } from './examSession';
import * as store from './attemptStore';
import { plainMathLabel } from './plainMath';

describe('testCode', () => {
  it.each([
    ['a1b2c3', 'A1B2C3'],
    ['  bm-a1b2c3 ', 'A1B2C3'],
    ['BM A1B2C3', 'A1B2C3'],
    ['b-m-a1b2c3', 'A1B2C3'],
    ['A1-B2-C3', 'A1B2C3'],
    ['a1b2c3d4e5', 'A1B2C3'],
    ['bmx123', 'BMX123'], // 6 belgi: kod tanasi "BM…" bilan boshlanishi mumkin, prefiks emas
    ['bm', 'BM'],
    ['!@#', ''],
    ['', ''],
    [null, ''],
    ['shär1', 'SHR1'],
  ])('normalizeCodeBody(%j) -> %j', (input, expected) => {
    expect(normalizeCodeBody(input)).toBe(expected);
  });

  it('bodyToCode prefiks qo‘shadi', () => {
    expect(bodyToCode('A1B2C3')).toBe('BM-A1B2C3');
  });

  it('validateCodeBody: bo‘sh, qisqa, to‘liq', () => {
    expect(validateCodeBody('')).toMatch(/kiriting/);
    expect(validateCodeBody('A1B')).toMatch(/6 ta belgi/);
    expect(validateCodeBody('A1B')).toMatch(/3 ta/);
    expect(validateCodeBody('A1B2C3')).toBe('');
  });
});

describe('studentTests utils', () => {
  it('attemptsInfo: cheksiz, limit, tugagan', () => {
    expect(attemptsInfo({ my_attempts_count: 2, max_attempts: 0 })).toMatchObject({ unlimited: true, exhausted: false, label: '2 / cheksiz', remaining: null });
    expect(attemptsInfo({ my_attempts_count: 1, max_attempts: 3 })).toMatchObject({ exhausted: false, remaining: 2, label: '1 / 3' });
    expect(attemptsInfo({ my_attempts_count: 3, max_attempts: 3 })).toMatchObject({ exhausted: true, remaining: 0 });
    expect(attemptsInfo({ my_attempts_count: 5, max_attempts: 3 }).exhausted).toBe(true);
    expect(attemptsInfo({}).label).toBe('0 / cheksiz');
  });

  it('showResultsRule va revealConditionText', () => {
    expect(showResultsRule({ show_results: 'score_only' })).toMatch(/Faqat ball/);
    expect(showResultsRule({ show_results: 'correct_answers', max_attempts: 2 })).toMatch(/urinishlaringiz tugagach yoki test yakunlangach/);
    expect(showResultsRule({ show_results: 'detailed', max_attempts: 0 })).toMatch(/faqat|test o'qituvchi tomonidan yakunlangach/);
    expect(revealConditionText('attempts_exhausted_or_test_completed')).toMatch(/urinishlaringiz tugagach/);
    expect(revealConditionText('boshqa')).toMatch(/yopiq/);
  });

  it('formatMinutes', () => {
    expect(formatMinutes(45)).toBe('45 daqiqa');
    expect(formatMinutes(90)).toBe('1 soat 30 daqiqa');
    expect(formatMinutes(120)).toBe('2 soat');
  });
});

describe('examSession.buildSession', () => {
  it('server vaqt offseti = serverNow - qabul qilingan vaqt', () => {
    const s = buildSession({ attempt: { server_time: '2026-01-01T10:00:10Z' } }, Date.parse('2026-01-01T10:00:00Z'));
    expect(s.serverOffsetMs).toBe(10000);
  });
  it('yaroqsiz server_time -> offset 0', () => {
    expect(buildSession({ attempt: { server_time: 'x' } }).serverOffsetMs).toBe(0);
  });
});

describe('attemptStore', () => {
  beforeEach(() => sessionStorage.clear());

  it('faol urinish belgisi va tozalash', () => {
    expect(store.getActiveAttempt(5)).toBeNull();
    store.setActiveAttempt(5, { attemptId: 9, expiresAtClientMs: 123 });
    expect(store.getActiveAttempt(5)).toEqual({ attemptId: 9, expiresAtClientMs: 123 });
    store.clearAttempt(5, 9);
    expect(store.getActiveAttempt(5)).toBeNull();
  });

  it('saqlanmagan javoblar: yozish, o‘qish, bo‘sh bo‘lsa kalit o‘chadi, buzuq JSON e’tiborsiz', () => {
    store.savePending(3, { 1: [2], 4: [] });
    expect(store.loadPending(3)).toEqual({ 1: [2], 4: [] });
    store.savePending(3, {});
    expect(sessionStorage.getItem('bm:attempt:pending:3')).toBeNull();
    sessionStorage.setItem('bm:attempt:pending:3', '{broken');
    expect(store.loadPending(3)).toEqual({});
    sessionStorage.setItem('bm:attempt:pending:3', JSON.stringify({ 1: ['x'], 2: [5] }));
    expect(store.loadPending(3)).toEqual({ 2: [5] });
  });

  it('belgilar (flags)', () => {
    store.saveFlags(3, [1, 2]);
    expect(store.loadFlags(3)).toEqual([1, 2]);
    store.saveFlags(3, []);
    expect(store.loadFlags(3)).toEqual([]);
  });

  it('storage ishlamasa jim o‘tadi (private rejim/kvota)', () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('quota');
    };
    try {
      expect(() => store.savePending(1, { 1: [2] })).not.toThrow();
      expect(() => store.setActiveAttempt(1, { attemptId: 1 })).not.toThrow();
    } finally {
      Storage.prototype.setItem = orig;
    }
  });

  it('xotira uzatmasi (handoff)', () => {
    store.putHandoff(7, { a: 1 });
    expect(store.peekHandoff(7)).toEqual({ a: 1 });
    expect(store.peekHandoff('7')).toEqual({ a: 1 });
    store.dropHandoff(7);
    expect(store.peekHandoff(7)).toBeNull();
  });
});

describe('plainMathLabel', () => {
  it('formulasiz matn -> null (label mazmunidan olinadi)', () => {
    expect(plainMathLabel('Oddiy javob')).toBeNull();
    expect(plainMathLabel('')).toBeNull();
    expect(plainMathLabel(null)).toBeNull();
  });
  it('formulali matn -> $ belgilarisiz oddiy matn', () => {
    expect(plainMathLabel('$9$')).toBe('9');
    expect(plainMathLabel('$1/2$')).toBe('1/2');
    expect(plainMathLabel('x $x^2+1$ y')).toBe('x x^2+1 y');
    expect(plainMathLabel(String.raw`$\frac{1}{2}$`)).toBe('frac 1 2');
    expect(plainMathLabel(String.raw`Narx: \$5 va $x$`)).toBe('Narx: $5 va x');
  });
  it('faqat bosh formula -> null', () => {
    expect(plainMathLabel('$$ $$')).toBeNull();
  });
});
