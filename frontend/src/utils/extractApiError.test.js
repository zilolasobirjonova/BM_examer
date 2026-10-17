import { describe, expect, it } from 'vitest';
import {
  GENERIC_ERROR,
  NETWORK_ERROR,
  SERVER_ERROR,
  TIMEOUT_ERROR,
  extractApiError,
  parseApiError,
} from './extractApiError';

const axiosErr = (status, data) => ({ isAxiosError: true, response: { status, data } });

describe('extractApiError', () => {
  it('{detail} ni qaytaradi', () => {
    expect(extractApiError(axiosErr(400, { detail: 'Xato bor', code: 'bad' }))).toBe('Xato bor');
  });

  it('DRF maydon xatolari: birinchi xabar + fieldErrors', () => {
    const err = axiosErr(400, { username: ['Bu login band.'], password: ['Juda qisqa.', 'Juda oddiy.'] });
    const parsed = parseApiError(err);
    expect(parsed.fieldErrors).toEqual({ username: 'Bu login band.', password: 'Juda qisqa. Juda oddiy.' });
    expect(parsed.message).toBe('username: Bu login band.');
    expect(parsed.status).toBe(400);
  });

  it('non_field_errors umumiy xabar bo‘ladi, fieldErrors ga tushmaydi', () => {
    const parsed = parseApiError(axiosErr(400, { non_field_errors: ['Mos emas'] }));
    expect(parsed.message).toBe('Mos emas');
    expect(parsed.fieldErrors).toEqual({});
  });

  it('simplejwt token xatosi: messages maydoni e‘tiborsiz', () => {
    const parsed = parseApiError(
      axiosErr(401, { detail: 'Token is expired', code: 'token_not_valid', messages: [{ message: 'x' }] }),
    );
    expect(parsed.message).toBe('Token is expired');
    expect(parsed.code).toBe('token_not_valid');
    expect(parsed.fieldErrors).toEqual({});
  });

  it('tarmoq xatosi (javob yo‘q)', () => {
    expect(extractApiError({ isAxiosError: true, request: {}, message: 'Network Error' })).toBe(NETWORK_ERROR);
  });

  it('timeout', () => {
    expect(extractApiError({ isAxiosError: true, code: 'ECONNABORTED', request: {} })).toBe(TIMEOUT_ERROR);
  });

  it('500 — HTML bo‘lsa ham umumiy server xatosi', () => {
    expect(extractApiError(axiosErr(500, '<!doctype html><html>trace</html>'))).toBe(SERVER_ERROR);
  });

  it('4xx HTML javob — status matni', () => {
    expect(extractApiError(axiosErr(404, '<html>Not found</html>'))).toBe("So'ralgan ma'lumot topilmadi.");
  });

  it('ichma-ich va massiv shakllarni yassilaydi', () => {
    expect(extractApiError(axiosErr(400, ['a', 'b']))).toBe('a b');
    expect(parseApiError(axiosErr(400, { items: [{ name: ['Majburiy'] }] })).fieldErrors.items).toBe('Majburiy');
  });

  it('oddiy Error va bo‘sh qiymat', () => {
    expect(extractApiError(new Error('boom'))).toBe('boom');
    expect(extractApiError(null)).toBe(GENERIC_ERROR);
    expect(extractApiError(undefined, 'Maxsus')).toBe('Maxsus');
  });
});
