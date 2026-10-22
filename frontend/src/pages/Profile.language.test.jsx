import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import Profile from './Profile';
import client from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { makeAdapter } from '../test/fakeAdapter';
import { makeUser } from '../test/renderApp';
import { renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';

// Bosqich 13b: Profil -> "Til darajasi" kartasi (faqat o'quvchi).
let original;
let calls;
let handler;
beforeEach(() => {
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'A', refresh: 'R' });
  const fake = makeAdapter((call) => handler(call));
  calls = fake.calls;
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
const card = () => screen.getByRole('heading', { name: 'Til darajasi' }).closest('section');

describe('Profile: til darajasi', () => {
  it('ikkita select (Tanlanmagan + A1..C1), izoh; Saqlash/Tozalash boshida o‘chiq', () => {
    render(STUDENT);
    const c = within(card());
    expect(c.getByText(/Faqat sizning darajangizdagi til testlari ko'rinadi/)).toBeInTheDocument();
    for (const name of ['Ingliz tili darajasi', 'Rus tili darajasi']) {
      const select = c.getByLabelText(name);
      expect(select).toHaveValue('');
      expect(within(select).getAllByRole('option')).toHaveLength(10);
    }
    expect(c.getByRole('button', { name: 'Saqlash' })).toBeDisabled();
    expect(c.getByRole('button', { name: 'Tozalash' })).toBeDisabled();
  });

  it('saqlash: PUT {english_level:"B1", russian_level:""}, setUser, toast', async () => {
    const user = userEvent.setup();
    const updated = { ...STUDENT, english_level: 'B1' };
    handler = (call) => (call.method === 'put' ? { status: 200, data: updated } : { status: 200, data: { count: 0, results: [] } });
    const { auth } = render(STUDENT);
    await user.selectOptions(within(card()).getByLabelText('Ingliz tili darajasi'), 'B1');
    await user.click(within(card()).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith(updated));
    expect(calls.find((c) => c.method === 'put')).toMatchObject({ url: '/auth/profile/', data: { english_level: 'B1', russian_level: '' } });
    expect(await screen.findByText('Til darajasi saqlandi')).toBeInTheDocument();
  });

  it('tozalash: ikkalasi ham "" yuboriladi', async () => {
    const user = userEvent.setup();
    const withLevels = { ...STUDENT, english_level: 'B2+', russian_level: 'A1' };
    handler = (call) => (call.method === 'put' ? { status: 200, data: STUDENT } : { status: 200, data: { count: 0, results: [] } });
    render(withLevels);
    expect(within(card()).getByLabelText('Ingliz tili darajasi')).toHaveValue('B2+');
    await user.click(within(card()).getByRole('button', { name: 'Tozalash' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'put')).toBeTruthy());
    expect(calls.find((c) => c.method === 'put').data).toMatchObject({ english_level: '', russian_level: '' });
    expect(await screen.findByText('Til darajasi tozalandi')).toBeInTheDocument();
  });

  it('backend maydon xatosi selectning ostida', async () => {
    const user = userEvent.setup();
    handler = (call) => (call.method === 'put' ? { status: 400, data: { russian_level: ['Yaroqsiz til darajasi.'] } } : { status: 200, data: { count: 0, results: [] } });
    const { auth } = render(STUDENT);
    await user.selectOptions(within(card()).getByLabelText('Rus tili darajasi'), 'A2');
    await user.click(within(card()).getByRole('button', { name: 'Saqlash' }));
    expect(await within(card()).findByText('Yaroqsiz til darajasi.')).toBeInTheDocument();
    expect(within(card()).getByLabelText('Rus tili darajasi')).toHaveAttribute('aria-invalid', 'true');
    expect(auth.setUser).not.toHaveBeenCalled();
  });

  it('o‘qituvchi va admin profilida karta YO‘Q', () => {
    const { unmount } = render(makeUser('teacher', { id: 8 }));
    expect(screen.queryByRole('heading', { name: 'Til darajasi' })).toBeNull();
    unmount();
    render(makeUser('admin', { id: 9 }));
    expect(screen.queryByRole('heading', { name: 'Til darajasi' })).toBeNull();
  });

  it('axe', async () => {
    const { container } = render(STUDENT);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
