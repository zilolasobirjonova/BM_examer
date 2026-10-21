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

// Bosqich 12b: Profil -> "Sinf darajasi" kartasi (faqat o'quvchi).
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
  handler = (call) => {
    if (call.method === 'get') return { status: 200, data: { count: 0, results: [] } };
    return { status: 200, data: {} };
  };
});
afterEach(() => {
  client.defaults.adapter = original;
});

const STUDENT = makeUser('student', { id: 21, username: 'oquvchi9', grade_level: null });
const render = (user) =>
  renderPage(
    <>
      <Profile />
      <Toaster />
    </>,
    { user },
  );
const card = () => screen.getByRole('heading', { name: 'Sinf darajasi' }).closest('section');

describe('Profile: sinf darajasi', () => {
  it('o‘quvchi: kartada select (1-11 + "Tanlanmagan") va izoh; Saqlash o‘zgarmaguncha o‘chiq', () => {
    render(STUDENT);
    const c = within(card());
    expect(c.getByText(/Faqat sizning darajangizdagi testlar ko'rinadi/)).toBeInTheDocument();
    const select = c.getByLabelText('Sinf darajasi');
    expect(select).toHaveValue('');
    expect(within(select).getAllByRole('option')).toHaveLength(12);
    expect(c.getByRole('button', { name: 'Saqlash' })).toBeDisabled();
    expect(c.getByRole('button', { name: 'Tozalash' })).toBeDisabled();
  });

  it('saqlash: PUT {grade_level: 5}, AuthContext.setUser yangilangan profil bilan, toast', async () => {
    const user = userEvent.setup();
    const updated = { ...STUDENT, grade_level: 5 };
    handler = (call) => (call.method === 'put' ? { status: 200, data: updated } : { status: 200, data: { count: 0, results: [] } });
    const { auth } = render(STUDENT);
    await user.selectOptions(within(card()).getByLabelText('Sinf darajasi'), '5');
    await user.click(within(card()).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith(updated));
    expect(calls.find((c) => c.method === 'put')).toMatchObject({ url: '/auth/profile/', data: { grade_level: 5 } });
    expect(await screen.findByText('Sinf darajasi saqlandi: 5-sinf')).toBeInTheDocument();
  });

  it('tozalash: mavjud daraja -> PUT {grade_level: null}', async () => {
    const user = userEvent.setup();
    const withGrade = { ...STUDENT, grade_level: 7 };
    handler = (call) => (call.method === 'put' ? { status: 200, data: { ...withGrade, grade_level: null } } : { status: 200, data: { count: 0, results: [] } });
    const { auth } = render(withGrade);
    expect(within(card()).getByLabelText('Sinf darajasi')).toHaveValue('7');
    await user.click(within(card()).getByRole('button', { name: 'Tozalash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith({ ...withGrade, grade_level: null }));
    expect(calls.find((c) => c.method === 'put')).toMatchObject({ url: '/auth/profile/', data: { grade_level: null } });
    expect(await screen.findByText('Sinf darajasi tozalandi')).toBeInTheDocument();
  });

  it('backend maydon xatosi (grade_level) selectning ostida; setUser chaqirilmaydi', async () => {
    const user = userEvent.setup();
    handler = (call) => (call.method === 'put' ? { status: 400, data: { grade_level: ['Sinf darajasi 1 dan 11 gacha bo‘lishi kerak.'] } } : { status: 200, data: { count: 0, results: [] } });
    const { auth } = render(STUDENT);
    await user.selectOptions(within(card()).getByLabelText('Sinf darajasi'), '3');
    await user.click(within(card()).getByRole('button', { name: 'Saqlash' }));
    expect(await within(card()).findByText('Sinf darajasi 1 dan 11 gacha bo‘lishi kerak.')).toBeInTheDocument();
    expect(within(card()).getByLabelText('Sinf darajasi')).toHaveAttribute('aria-invalid', 'true');
    expect(auth.setUser).not.toHaveBeenCalled();
  });

  it('umumiy (tarmoq/server) xato kartada alert sifatida', async () => {
    const user = userEvent.setup();
    handler = (call) => (call.method === 'put' ? { status: 500, data: '<html>' } : { status: 200, data: { count: 0, results: [] } });
    render(STUDENT);
    await user.selectOptions(within(card()).getByLabelText('Sinf darajasi'), '3');
    await user.click(within(card()).getByRole('button', { name: 'Saqlash' }));
    expect(await within(card()).findByRole('alert')).toHaveTextContent(/Serverda xatolik/);
  });

  it('o‘qituvchi va admin profilida daraja kartasi YO‘Q', () => {
    const { unmount } = render(makeUser('teacher', { id: 8 }));
    expect(screen.queryByRole('heading', { name: 'Sinf darajasi' })).toBeNull();
    unmount();
    render(makeUser('admin', { id: 9 }));
    expect(screen.queryByRole('heading', { name: 'Sinf darajasi' })).toBeNull();
  });

  it('axe', async () => {
    const { container } = render(STUDENT);
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
