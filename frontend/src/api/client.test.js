import { beforeEach, describe, expect, it, vi } from 'vitest';
import client, { refreshClient, setAuthFailureHandler } from './client';
import tokenStorage from './tokenStorage';
import { makeAdapter } from '../test/fakeAdapter';

function install(handler) {
  const { adapter, calls } = makeAdapter(handler);
  client.defaults.adapter = adapter;
  refreshClient.defaults.adapter = adapter;
  return calls;
}

describe('axios refresh interceptor', () => {
  let onFailure;

  beforeEach(() => {
    tokenStorage.clear();
    tokenStorage.setTokens({ access: 'old-access', refresh: 'good-refresh' });
    onFailure = vi.fn();
    setAuthFailureHandler(onFailure);
  });

  it('Authorization header qo‘shadi', async () => {
    const calls = install(() => ({ status: 200, data: { ok: true } }));
    await client.get('/auth/profile/');
    expect(calls[0].auth).toBe('Bearer old-access');
  });

  it('401 -> refresh -> asl so‘rovni yangi token bilan qayta yuboradi', async () => {
    const calls = install(({ url, auth, data }) => {
      if (url === '/auth/refresh/') {
        expect(data).toEqual({ refresh: 'good-refresh' });
        return { status: 200, data: { access: 'new-access' } };
      }
      if (auth === 'Bearer new-access') return { status: 200, data: { name: 'ok' } };
      return { status: 401, data: { detail: 'expired', code: 'token_not_valid' } };
    });

    const res = await client.get('/auth/profile/');

    expect(res.data).toEqual({ name: 'ok' });
    expect(tokenStorage.getAccess()).toBe('new-access');
    expect(calls.map((c) => c.url)).toEqual(['/auth/profile/', '/auth/refresh/', '/auth/profile/']);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('parallel 401 lar uchun BITTA refresh', async () => {
    let releaseRefresh;
    const gate = new Promise((r) => {
      releaseRefresh = r;
    });
    const calls = install(async ({ url, auth }) => {
      if (url === '/auth/refresh/') {
        await gate;
        return { status: 200, data: { access: 'new-access' } };
      }
      if (auth === 'Bearer new-access') return { status: 200, data: { url } };
      return { status: 401, data: { detail: 'expired' } };
    });

    const p = [client.get('/a/'), client.get('/b/'), client.get('/c/')];
    // Barcha 3 ta so'rov 401 olib, refresh kutayotganiga ishonch hosil qilamiz
    await vi.waitFor(() => expect(calls.filter((c) => c.url !== '/auth/refresh/').length).toBe(3));
    releaseRefresh();
    const results = await Promise.all(p);

    expect(results.map((r) => r.data.url)).toEqual(['/a/', '/b/', '/c/']);
    expect(calls.filter((c) => c.url === '/auth/refresh/')).toHaveLength(1);
  });

  it('refresh muvaffaqiyatsiz -> tokenlar o‘chadi, logout handler chaqiriladi, xato qaytadi', async () => {
    const calls = install(({ url }) => {
      if (url === '/auth/refresh/') return { status: 401, data: { detail: 'Token is invalid', code: 'token_not_valid' } };
      return { status: 401, data: { detail: 'expired' } };
    });

    await expect(client.get('/auth/profile/')).rejects.toMatchObject({ response: { status: 401 } });

    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    expect(onFailure).toHaveBeenCalledTimes(1);
    // Loop yo'q: asl so'rov 1 marta + refresh 1 marta
    expect(calls.map((c) => c.url)).toEqual(['/auth/profile/', '/auth/refresh/']);
  });

  it('qayta yuborilgan so‘rov yana 401 bersa — loop bo‘lmaydi', async () => {
    const calls = install(({ url }) => {
      if (url === '/auth/refresh/') return { status: 200, data: { access: 'new-access' } };
      return { status: 401, data: { detail: 'nope' } };
    });

    await expect(client.get('/x/')).rejects.toMatchObject({ response: { status: 401 } });
    expect(calls.map((c) => c.url)).toEqual(['/x/', '/auth/refresh/', '/x/']);
  });

  it('skipAuth (login) so‘rovi 401 da refresh urinmaydi va header yubormaydi', async () => {
    const calls = install(() => ({ status: 401, data: { detail: 'No active account' } }));

    await expect(client.post('/auth/login/', { username: 'a', password: 'b' }, { skipAuth: true })).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].auth).toBeNull();
    expect(onFailure).not.toHaveBeenCalled();
    expect(tokenStorage.getRefresh()).toBe('good-refresh');
  });

  it('refresh token yo‘q bo‘lsa — darhol logout', async () => {
    tokenStorage.clear();
    tokenStorage.setTokens({ access: 'old-access' });
    const calls = install(() => ({ status: 401, data: { detail: 'expired' } }));

    await expect(client.get('/x/')).rejects.toBeDefined();
    expect(calls).toHaveLength(1);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it('refresh paytida tarmoq xatosi bo‘lsa tokenlar saqlanadi (logout yo‘q)', async () => {
    install(({ url }) => {
      if (url === '/auth/refresh/') return { status: 503, data: {} };
      return { status: 401, data: {} };
    });

    await expect(client.get('/x/')).rejects.toBeDefined();
    expect(onFailure).not.toHaveBeenCalled();
    expect(tokenStorage.getRefresh()).toBe('good-refresh');
  });
});
