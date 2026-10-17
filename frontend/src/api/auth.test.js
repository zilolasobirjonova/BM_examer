import { beforeEach, describe, expect, it } from 'vitest';
import client, { refreshClient } from './client';
import tokenStorage from './tokenStorage';
import { changePassword, logout as apiLogout, LOGOUT_TIMEOUT_MS } from './auth';
import { makeAdapter } from '../test/fakeAdapter';

function install(handler) {
  const { adapter, calls } = makeAdapter(handler);
  client.defaults.adapter = adapter;
  refreshClient.defaults.adapter = adapter;
  return calls;
}

beforeEach(() => {
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'old-access', refresh: 'old-refresh' });
});

describe('api/auth', () => {
  it('logout: refresh bilan POST, Authorization yuborilmaydi, timeout qisqa', async () => {
    const calls = install(() => ({ status: 205, data: '' }));
    await apiLogout('old-refresh');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/logout/', data: { refresh: 'old-refresh' }, auth: null });
    expect(calls[0].timeout).toBe(LOGOUT_TIMEOUT_MS);
  });

  it('changePassword: javobdagi yangi access/refresh saqlanadi', async () => {
    install(() => ({ status: 200, data: { detail: 'ok', access: 'new-a', refresh: 'new-r' } }));
    const data = await changePassword('a', 'b');
    expect(data.detail).toBe('ok');
    expect(tokenStorage.getAccess()).toBe('new-a');
    expect(tokenStorage.getRefresh()).toBe('new-r');
  });

  it('changePassword: tokenlar kelmasa mavjudlari buzilmaydi', async () => {
    install(() => ({ status: 200, data: { detail: 'ok' } }));
    await changePassword('a', 'b');
    expect(tokenStorage.getRefresh()).toBe('old-refresh');
  });
});
