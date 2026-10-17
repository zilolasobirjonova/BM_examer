import { describe, expect, it } from 'vitest';
import { formatDate, formatDuration } from './formatDate';
import { safeInternalPath } from './roles';

describe('formatDate', () => {
  it('DD.MM.YYYY', () => {
    expect(formatDate(new Date(2026, 0, 5, 9, 7))).toBe('05.01.2026');
    expect(formatDate(new Date(2026, 0, 5, 9, 7), { withTime: true })).toBe('05.01.2026 09:07');
  });
  it('noto‘g‘ri qiymat -> "—"', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('abc')).toBe('—');
  });
});

describe('formatDuration', () => {
  it('MM:SS va H:MM:SS', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(61)).toBe('01:01');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(-5)).toBe('00:00');
  });
});

describe('safeInternalPath', () => {
  it('open redirect ga yo‘l qo‘ymaydi', () => {
    expect(safeInternalPath('/admin')).toBe('/admin');
    expect(safeInternalPath('//evil.com')).toBeNull();
    expect(safeInternalPath('https://evil.com')).toBeNull();
    expect(safeInternalPath('/\\evil.com')).toBeNull();
    expect(safeInternalPath(undefined)).toBeNull();
  });
});
