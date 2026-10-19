import { describe, expect, it } from 'vitest';
import { formatRelative } from './formatRelative';

const NOW = Date.parse('2026-06-15T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('formatRelative', () => {
  it('1 daqiqadan kam — "hozirgina"', () => {
    expect(formatRelative(ago(0), NOW)).toBe('hozirgina');
    expect(formatRelative(ago(59_999), NOW)).toBe('hozirgina');
  });
  it('daqiqa, soat, kun', () => {
    expect(formatRelative(ago(MIN), NOW)).toBe('1 daqiqa oldin');
    expect(formatRelative(ago(5 * MIN + 20_000), NOW)).toBe('5 daqiqa oldin');
    expect(formatRelative(ago(59 * MIN), NOW)).toBe('59 daqiqa oldin');
    expect(formatRelative(ago(HOUR), NOW)).toBe('1 soat oldin');
    expect(formatRelative(ago(23 * HOUR), NOW)).toBe('23 soat oldin');
    expect(formatRelative(ago(DAY), NOW)).toBe('1 kun oldin');
    expect(formatRelative(ago(6 * DAY), NOW)).toBe('6 kun oldin');
  });
  it('7 kundan eskisi — sana', () => {
    expect(formatRelative('2026-06-01T12:00:00Z', NOW)).toMatch(/^\d{2}\.\d{2}\.2026$/);
  });
  it('vaqt zonasi: bir xil lahza turli ofset yozuvida bir xil natija beradi', () => {
    expect(formatRelative('2026-06-15T11:55:00Z', NOW)).toBe('5 daqiqa oldin');
    expect(formatRelative('2026-06-15T16:55:00+05:00', NOW)).toBe('5 daqiqa oldin');
    expect(formatRelative('2026-06-15T07:55:00-04:00', NOW)).toBe('5 daqiqa oldin');
  });
  it('mijoz soati orqada qolsa (kelajakdagi vaqt) manfiy chiqmaydi — "hozirgina"', () => {
    expect(formatRelative(new Date(NOW + 3 * MIN).toISOString(), NOW)).toBe('hozirgina');
  });
  it('Date, son va noto‘g‘ri qiymat', () => {
    expect(formatRelative(new Date(NOW - 2 * HOUR), NOW)).toBe('2 soat oldin');
    expect(formatRelative(NOW - 3 * MIN, NOW)).toBe('3 daqiqa oldin');
    expect(formatRelative('abc', NOW)).toBe('');
    expect(formatRelative(null, NOW)).toBe('');
    expect(formatRelative('', NOW)).toBe('');
  });
});
