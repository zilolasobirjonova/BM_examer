import { useEffect } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import client, { refreshClient } from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { AuthProvider } from './AuthContext';
import useAuth from '../hooks/useAuth';
import { makeAdapter } from '../test/fakeAdapter';
import { makeUser } from '../test/renderApp';

const holder = { api: null };
function Probe() {
  const auth = useAuth();
  useEffect(() => {
    holder.api = auth;
  });
  return <p>{auth.user ? auth.user.username : 'anon'}</p>;
}

async function setup(handler) {
  const { adapter, calls } = makeAdapter(handler);
  client.defaults.adapter = adapter;
  refreshClient.defaults.adapter = adapter;
  tokenStorage.setTokens({ access: 'expired-access', refresh: 'R1' });
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await screen.findByText('anon'); // profil 401 -> anon; keyin qo'lda user o'rnatamiz
  tokenStorage.setTokens({ access: 'expired-access', refresh: 'R1' });
  act(() => holder.api.setUser(makeUser('student')));
  await screen.findByText('student1');
  return calls;
}

beforeEach(() => tokenStorage.clear());

const profileFails = (c) => (c.url === '/auth/profile/' ? { status: 403, data: {} } : null);

describe('AuthContext.logout', () => {
  it('serverga refresh bilan POST qiladi (Authorization siz), keyin tokenlar tozalanadi', async () => {
    const calls = await setup((c) => profileFails(c) || { status: 205, data: '' });
    await act(() => holder.api.logout());
    const call = calls.find((c) => c.url === '/auth/logout/');
    expect(call.data).toEqual({ refresh: 'R1' });
    expect(call.auth).toBeNull();
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
    expect(await screen.findByText('anon')).toBeInTheDocument();
  });

  it('server 500 bersa ham tokenlar tozalanadi va user=null', async () => {
    await setup((c) => profileFails(c) || { status: 500, data: {} });
    await act(() => holder.api.logout());
    expect(tokenStorage.hasSession()).toBe(false);
    expect(await screen.findByText('anon')).toBeInTheDocument();
  });

  it('server 400 (yaroqsiz refresh) bersa ham chiqiladi', async () => {
    await setup((c) => profileFails(c) || { status: 400, data: { detail: 'bad' } });
    await act(() => holder.api.logout());
    expect(tokenStorage.hasSession()).toBe(false);
  });

  it('tarmoq xatosi / timeout bo‘lsa ham chiqiladi', async () => {
    await setup((c) => {
      if (c.url === '/auth/logout/') throw Object.assign(new Error('timeout'), { isAxiosError: true, code: 'ECONNABORTED' });
      return profileFails(c);
    });
    await act(() => holder.api.logout());
    expect(tokenStorage.hasSession()).toBe(false);
    expect(await screen.findByText('anon')).toBeInTheDocument();
  });

  it('logout 401 olsa ham refresh urinmaydi (loop yo‘q)', async () => {
    const calls = await setup((c) => profileFails(c) || { status: 401, data: {} });
    await act(() => holder.api.logout());
    expect(calls.filter((c) => c.url === '/auth/refresh/')).toHaveLength(0);
    expect(tokenStorage.hasSession()).toBe(false);
  });
});
