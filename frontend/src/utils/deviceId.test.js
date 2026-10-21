import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { DEVICE_ID_KEY, DEVICE_ID_RE, getDeviceId, resetDeviceIdForTests } from './deviceId';

beforeEach(() => {
  localStorage.clear();
  resetDeviceIdForTests();
});
afterEach(() => vi.restoreAllMocks());

describe('getDeviceId', () => {
  it('birinchi chaqiruvda yaratadi, localStorage ga saqlaydi va keyin bir xil qiymat beradi', () => {
    const a = getDeviceId();
    expect(a).toMatch(DEVICE_ID_RE);
    expect(localStorage.getItem(DEVICE_ID_KEY)).toBe(a);
    expect(getDeviceId()).toBe(a);
  });

  it('saqlangan yaroqli qiymatni ishlatadi; yaroqsizini (noto‘g‘ri format) almashtiradi', () => {
    localStorage.setItem(DEVICE_ID_KEY, 'abc-123');
    expect(getDeviceId()).toBe('abc-123');
    localStorage.setItem(DEVICE_ID_KEY, 'bad value!');
    const fresh = getDeviceId();
    expect(fresh).toMatch(DEVICE_ID_RE);
    expect(fresh).not.toBe('bad value!');
  });

  it('crypto.randomUUID yo‘q bo‘lsa getRandomValues, u ham yo‘q bo‘lsa Math.random bilan yaratadi', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a) => a.fill(171) });
    expect(getDeviceId()).toBe('ab'.repeat(16));
    localStorage.clear();
    resetDeviceIdForTests();
    vi.stubGlobal('crypto', undefined);
    expect(getDeviceId()).toMatch(DEVICE_ID_RE);
    vi.unstubAllGlobals();
  });

  it('storage xato bersa xotirada saqlaydi (bir xil qiymat qaytadi) va xato otmaydi', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const a = getDeviceId();
    expect(a).toMatch(DEVICE_ID_RE);
    expect(getDeviceId()).toBe(a);
    expect(a.length).toBeLessThanOrEqual(64);
  });
});

describe('X-Device-Id interceptor', () => {
  it('har so‘rovda header yuboriladi (autentifikatsiyasiz ham)', async () => {
    const seen = [];
    client.defaults.adapter = async (config) => {
      seen.push(config.headers.get('X-Device-Id'));
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config, request: {} };
    };
    await client.get('/tests/');
    await client.post('/tests/1/save-answer/', {}, { skipAuth: true });
    const id = getDeviceId();
    expect(seen).toHaveLength(2);
    expect(seen).toEqual([id, id]);
  });
});
