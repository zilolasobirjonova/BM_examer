import { describe, expect, it } from 'vitest';
import {
  GENERIC_ERROR,
  NETWORK_ERROR,
  SERVER_ERROR,
  THROTTLE_ERROR,
  TIMEOUT_ERROR,
  extractApiError,
  parseApiError,
  parseRetryAfter,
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

describe('429 (throttle)', () => {
  const err429 = (headers, data = { detail: 'Request was throttled.', code: 'throttled' }) => ({
    isAxiosError: true,
    response: { status: 429, data, headers },
  });

  it('Retry-After soniyasi xabarga qoвЂshiladi', () => {
    const parsed = parseApiError(err429({ 'retry-after': '37' }));
    expect(parsed.message).toBe("Juda ko'p urinish. 37 soniyadan keyin qayta urinib ko'ring.");
    expect(parsed.retryAfter).toBe(37);
    expect(parsed.status).toBe(429);
    expect(parsed.code).toBe('throttled');
  });

  it('AxiosHeaders (get) va bosh harfli kalit ham oвЂqiladi', () => {
    expect(extractApiError(err429({ get: (k) => (k === 'retry-after' ? '5' : null) }))).toMatch(/5 soniyadan/);
    expect(extractApiError(err429({ 'Retry-After': '9' }))).toMatch(/9 soniyadan/);
  });

  it('Retry-After yoвЂq yoki yaroqsiz boвЂlsa umumiy xabar', () => {
    expect(extractApiError(err429({}))).toBe(THROTTLE_ERROR);
    expect(extractApiError(err429(undefined))).toBe(THROTTLE_ERROR);
    expect(extractApiError(err429({ 'retry-after': 'abc' }))).toBe(THROTTLE_ERROR);
    expect(parseApiError(err429({})).retryAfter).toBeNull();
  });

  it('backend matni (inglizcha) ishlatilmaydi, tanasiz 429 ham ishlaydi', () => {
    expect(extractApiError(err429({ 'retry-after': '3' }, ''))).toMatch(/3 soniyadan/);
    expect(extractApiError(err429({ 'retry-after': '3' }))).not.toMatch(/throttled/i);
  });

  it('Retry-After HTTP sana boвЂlsa soniyaga aylantiriladi', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(parseRetryAfter({ 'retry-after': 'Thu, 01 Jan 2026 00:00:30 GMT' }, now)).toBe(30);
  });
});


describe('yangi backend kodlari (2-bosqich)', () => {
  const err = (status, data) => ({ isAxiosError: true, response: { status, data, headers: {} } });

  it.each([
    ['user_has_data', /nofaol qiling/i],
    ['last_admin', /boshqa foydalanuvchini admin qiling/i],
    ['already_requested', /ko'rib chiqilmoqda/i],
    ['no_pending_request', /ro'yxatni yangilang/i],
    ['test_not_active', /yakunlangan/i],
  ])('%s: backend xabari message da QOLADI, hint alohida', (code, hintRx) => {
    const p = parseApiError(err(409, { detail: 'Backend xabari.', code }));
    expect(p.message).toBe('Backend xabari.');
    expect(p.code).toBe(code);
    expect(p.hint).toMatch(hintRx);
    expect(p.status).toBe(409);
  });

  it('tanilmagan kodda hint yo‘q', () => {
    expect(parseApiError(err(400, { detail: 'x', code: 'cannot_delete_self' })).hint).toBeNull();
  });

  it('login xatosi (no_active_account): bitta izchil matn "Login yoki parol noto‘g‘ri."', () => {
    const p = parseApiError(err(401, { detail: "Username yoki parol noto'g'ri.", code: 'no_active_account' }));
    expect(p.message).toBe("Login yoki parol noto'g'ri.");
  });

  it('o‘zbekcha field xatolari (already_taken) maydon bo‘yicha', () => {
    const p = parseApiError(err(400, { username: ['Bu username band. Boshqasini tanlang.'] }));
    expect(p.fieldErrors).toEqual({ username: 'Bu username band. Boshqasini tanlang.' });
  });
});

describe('texnik iboralar', () => {
  it('"(is_active=false)" xabardan olib tashlanadi', () => {
    const p = parseApiError({
      isAxiosError: true,
      response: { status: 409, data: { detail: "O'chirib bo'lmaydi. Uni nofaol qiling (is_active=false).", code: 'user_has_data' }, headers: {} },
    });
    expect(p.message).toBe("O'chirib bo'lmaydi. Uni nofaol qiling.");
  });
});
