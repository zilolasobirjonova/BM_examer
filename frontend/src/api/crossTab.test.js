import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import client, { refreshClient, setAuthFailureHandler } from './client';
import tokenStorage from './tokenStorage';
import { makeAdapter } from '../test/fakeAdapter';

function install(handler) {
  const { adapter, calls } = makeAdapter(handler);
  client.defaults.adapter = adapter;
  refreshClient.defaults.adapter = adapter;
  return calls;
}

// "Boshqa tab yangilagan" holatni taqlid qiladi: storage'ga to'g'ridan-to'g'ri A2/R2 yozadi.
function otherTabRefreshed() {
  localStorage.setItem(tokenStorage.keys.ACCESS_KEY, 'A2');
  localStorage.setItem(tokenStorage.keys.REFRESH_KEY, 'R2');
}

describe('tablararo refresh (boshqa tab + navigator.locks)', () => {
  let failure;

  beforeEach(() => {
    tokenStorage.clear();
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    failure = vi.fn();
    setAuthFailureHandler(failure);
  });

  afterEach(() => {
    delete navigator.locks;
  });

  it('refresh 401 (R1 boshqa tab tomonidan sarflangan), storage da A2/R2 -> logout BO‘LMAYDI, so‘rov A2 bilan qayta uriladi', async () => {
    const calls = install(({ url, auth }) => {
      if (url === '/auth/refresh/') {
        otherTabRefreshed(); // javob kelguncha boshqa tab R1 ni sarflab bo'lgan
        return { status: 401, data: { detail: 'blacklisted', code: 'token_not_valid' } };
      }
      return auth === 'Bearer A2' ? { status: 200, data: { ok: true } } : { status: 401, data: {} };
    });

    const res = await client.get('/x/');

    expect(res.data).toEqual({ ok: true });
    expect(failure).not.toHaveBeenCalled();
    expect(tokenStorage.getRefresh()).toBe('R2');
    expect(tokenStorage.getAccess()).toBe('A2');
    expect(calls.filter((c) => c.url === '/auth/refresh/')).toHaveLength(1);
  });

  it('refresh 400 ham xuddi shunday (boshqa tab yangilagan bo‘lsa tozalanmaydi)', async () => {
    install(({ url, auth }) => {
      if (url === '/auth/refresh/') {
        otherTabRefreshed();
        return { status: 400, data: {} };
      }
      return auth === 'Bearer A2' ? { status: 200, data: {} } : { status: 401, data: {} };
    });
    await expect(client.get('/x/')).resolves.toBeDefined();
    expect(failure).not.toHaveBeenCalled();
  });

  it('refresh 401 va token o‘zgarmagan (haqiqiy yaroqsiz) -> logout', async () => {
    install(({ url }) => ({ status: 401, data: url === '/auth/refresh/' ? { code: 'token_not_valid' } : {} }));
    await expect(client.get('/x/')).rejects.toBeDefined();
    expect(failure).toHaveBeenCalledTimes(1);
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('lock ichida token qayta o‘qiladi: boshqa tab kutish paytida yangilagan bo‘lsa refresh YUBORILMAYDI', async () => {
    // navigator.locks: lockni "boshqa tab" ushlab turibdi; u bo'shaganda storage allaqachon A2/R2.
    let releaseOtherTab;
    const otherTab = new Promise((r) => {
      releaseOtherTab = r;
    });
    const requestSpy = vi.fn(async (_name, cb) => {
      await otherTab;
      return cb();
    });
    Object.defineProperty(navigator, 'locks', { value: { request: requestSpy }, configurable: true });

    const calls = install(({ url, auth }) => {
      if (url === '/auth/refresh/') return { status: 200, data: { access: 'A3', refresh: 'R3' } };
      return auth === 'Bearer A2' ? { status: 200, data: { ok: 1 } } : { status: 401, data: {} };
    });

    const p = client.get('/x/');
    await vi.waitFor(() => expect(requestSpy).toHaveBeenCalledWith('bm-refresh', expect.any(Function)));
    otherTabRefreshed();
    releaseOtherTab();
    const res = await p;

    expect(res.data).toEqual({ ok: 1 });
    expect(calls.some((c) => c.url === '/auth/refresh/')).toBe(false);
    expect(calls.map((c) => c.auth)).toEqual(['Bearer A1', 'Bearer A2']);
    expect(failure).not.toHaveBeenCalled();
  });

  it('navigator.locks bo‘lsa oddiy refresh ham lock orqali o‘tadi', async () => {
    const requestSpy = vi.fn((_n, cb) => cb());
    Object.defineProperty(navigator, 'locks', { value: { request: requestSpy }, configurable: true });
    install(({ url, auth }) => {
      if (url === '/auth/refresh/') return { status: 200, data: { access: 'A2', refresh: 'R2' } };
      return auth === 'Bearer A2' ? { status: 200, data: {} } : { status: 401, data: {} };
    });
    await client.get('/x/');
    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(tokenStorage.getRefresh()).toBe('R2');
  });

  it('navigator.locks yo‘q bo‘lsa (fallback) ham refresh ishlaydi', async () => {
    expect(navigator.locks).toBeUndefined();
    install(({ url, auth }) => {
      if (url === '/auth/refresh/') return { status: 200, data: { access: 'A2', refresh: 'R2' } };
      return auth === 'Bearer A2' ? { status: 200, data: {} } : { status: 401, data: {} };
    });
    await expect(client.get('/x/')).resolves.toBeDefined();
  });
});

describe('logout vs yo‘ldagi refresh (zombi sessiya)', () => {
  beforeEach(() => {
    tokenStorage.clear();
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    setAuthFailureHandler(vi.fn());
  });

  it('logout paytida kech kelgan refresh javobi tokenlarni qayta YOZMAYDI (hasSession===false)', async () => {
    let releaseRefresh;
    const gate = new Promise((r) => {
      releaseRefresh = r;
    });
    const calls = install(async ({ url, auth }) => {
      if (url === '/auth/refresh/') {
        await gate;
        return { status: 200, data: { access: 'A2', refresh: 'R2' } };
      }
      return auth === 'Bearer A2' ? { status: 200, data: {} } : { status: 401, data: {} };
    });

    const p = client.get('/x/').catch((e) => e);
    await vi.waitFor(() => expect(calls.some((c) => c.url === '/auth/refresh/')).toBe(true));
    tokenStorage.clear(); // logout
    releaseRefresh();
    const err = await p;

    expect(err).toBeInstanceOf(Error);
    expect(tokenStorage.hasSession()).toBe(false);
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    // Asl so'rov yangi token bilan qayta yuborilmagan
    expect(calls.filter((c) => c.url === '/x/')).toHaveLength(1);
  });

  it('bumpEpoch (logout boshlandi) ham kech refresh natijasini bekor qiladi', async () => {
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const calls = install(async ({ url }) => {
      if (url === '/auth/refresh/') {
        await gate;
        return { status: 200, data: { access: 'A2', refresh: 'R2' } };
      }
      return { status: 401, data: {} };
    });
    const p = client.get('/x/').catch((e) => e);
    await vi.waitFor(() => expect(calls.some((c) => c.url === '/auth/refresh/')).toBe(true));
    tokenStorage.bumpEpoch();
    release();
    await p;
    expect(tokenStorage.getRefresh()).toBe('R1'); // R2 yozilmadi
    expect(tokenStorage.getAccess()).toBe('A1');
  });

  it('logout paytida refresh 401 bersa va epoch o‘zgargan bo‘lsa — boshqa tab deb qayta urinilmaydi', async () => {
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const calls = install(async ({ url }) => {
      if (url === '/auth/refresh/') {
        await gate;
        otherTabRefreshed();
        return { status: 401, data: {} };
      }
      return { status: 401, data: {} };
    });
    const p = client.get('/x/').catch((e) => e);
    await vi.waitFor(() => expect(calls.some((c) => c.url === '/auth/refresh/')).toBe(true));
    tokenStorage.bumpEpoch();
    release();
    await p;
    expect(calls.filter((c) => c.url === '/x/')).toHaveLength(1);
  });
});

describe('konfiguratsiya', () => {
  it('avatar (FormData) yuklash katta timeout oladi, oddiy so‘rov 20 s', async () => {
    const { updateProfile } = await import('./auth');
    const { UPLOAD_TIMEOUT_MS, DEFAULT_TIMEOUT_MS } = await import('./client');
    const calls = install(() => ({ status: 200, data: {} }));
    tokenStorage.setTokens({ access: 'A1', refresh: 'R1' });
    await updateProfile(new FormData());
    await updateProfile({ first_name: 'A' });
    expect(calls[0].timeout).toBe(UPLOAD_TIMEOUT_MS);
    expect(calls[1].timeout).toBe(DEFAULT_TIMEOUT_MS);
    expect(UPLOAD_TIMEOUT_MS).toBeGreaterThan(DEFAULT_TIMEOUT_MS);
  });
});
