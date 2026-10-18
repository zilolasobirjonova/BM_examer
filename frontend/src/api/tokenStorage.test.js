import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import tokenStorage from './tokenStorage';

const { ACCESS_KEY, REFRESH_KEY } = tokenStorage.keys;

beforeEach(() => tokenStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('tokenStorage', () => {
  it('localStorage ga yozadi va o‘qiydi', () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    expect(localStorage.getItem(ACCESS_KEY)).toBe('A');
    expect(localStorage.getItem(REFRESH_KEY)).toBe('R');
    expect(tokenStorage.getAccess()).toBe('A');
    expect(tokenStorage.hasSession()).toBe(true);
  });

  it('clear() hamma narsani o‘chiradi va epoch ni oshiradi', () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    const e = tokenStorage.getEpoch();
    tokenStorage.clear();
    expect(tokenStorage.hasSession()).toBe(false);
    expect(tokenStorage.getEpoch()).toBeGreaterThan(e);
  });

  it('storage yozishda xato bersa (private rejim) token xotira zaxirasida qoladi', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    expect(tokenStorage.getAccess()).toBe('A');
    expect(tokenStorage.getRefresh()).toBe('R');
    expect(tokenStorage.hasSession()).toBe(true);
  });

  it('storage butunlay yo‘q (getItem ham tashlaydi) — xotira zaxirasi ishlaydi, clear() tashlamaydi', () => {
    tokenStorage.setTokens({ access: 'A0', refresh: 'R0' });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(tokenStorage.getAccess()).toBe('A0');
    tokenStorage.setTokens({ access: 'A1' });
    expect(tokenStorage.getAccess()).toBe('A1');
    expect(() => tokenStorage.clear()).not.toThrow();
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('storage ishlaydi va bo‘sh: boshqa tab chiqib ketgan bo‘lsa xotira nusxasi "zombi" sessiya bermaydi', () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    // boshqa tab storage'ni tozaladi (storage event bu tabga faqat xabar beradi)
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('syncFromStorage: boshqa tab yozgan qiymatlarni xotiraga oladi', () => {
    tokenStorage.setTokens({ access: 'A', refresh: 'R' });
    localStorage.setItem(ACCESS_KEY, 'A2');
    localStorage.setItem(REFRESH_KEY, 'R2');
    tokenStorage.syncFromStorage();
    expect(tokenStorage.getAccess()).toBe('A2');
    expect(tokenStorage.getRefresh()).toBe('R2');
  });

  it('bumpEpoch epoch ni oshiradi', () => {
    const e = tokenStorage.getEpoch();
    tokenStorage.bumpEpoch();
    expect(tokenStorage.getEpoch()).toBe(e + 1);
  });
});
