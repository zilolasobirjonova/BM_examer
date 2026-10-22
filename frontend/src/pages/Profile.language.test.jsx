import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Toaster } from 'react-hot-toast';
import Profile from './Profile';
import client from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { makeAdapter } from '../test/fakeAdapter';
import { makeUser } from '../test/renderApp';
import { renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';

// Bosqich 13b qarori: o'quvchi til darajasini tanlamaydi -> Profilda "Til darajasi" kartasi YO'Q.
let original;
let handler;
beforeEach(() => {
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'A', refresh: 'R' });
  const fake = makeAdapter((call) => handler(call));
  original = client.defaults.adapter;
  client.defaults.adapter = fake.adapter;
  handler = (call) => (call.method === 'get' ? { status: 200, data: { count: 0, results: [] } } : { status: 200, data: {} });
});
afterEach(() => {
  client.defaults.adapter = original;
});

const STUDENT = makeUser('student', { id: 21, username: 'oquvchi9', english_level: '', russian_level: '' });
const render = (user) =>
  renderPage(
    <>
      <Profile />
      <Toaster />
    </>,
    { user },
  );
describe('Profile: til darajasi kartasi olib tashlangan', () => {
  it('o‘quvchi profilida karta va selectlar yo‘q (sinf darajasi kartasi qoladi)', () => {
    render(STUDENT);
    expect(screen.queryByRole('heading', { name: 'Til darajasi' })).toBeNull();
    expect(screen.queryByLabelText('Ingliz tili darajasi')).toBeNull();
    expect(screen.queryByLabelText('Rus tili darajasi')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sinf darajasi' })).toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = render(STUDENT);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
