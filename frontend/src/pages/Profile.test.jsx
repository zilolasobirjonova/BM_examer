import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Profile from './Profile';
import client from '../api/client';
import tokenStorage from '../api/tokenStorage';
import { validateAvatarFile } from '../utils/avatar';
import { makeAdapter } from '../test/fakeAdapter';
import { makeUser } from '../test/renderApp';
import { renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';

let original;
let calls;
let handler;

beforeEach(() => {
  tokenStorage.clear();
  tokenStorage.setTokens({ access: 'OLD_A', refresh: 'OLD_R' });
  const fake = makeAdapter((call) => handler(call));
  calls = fake.calls;
  original = client.defaults.adapter;
  client.defaults.adapter = fake.adapter;
  handler = () => ({ status: 200, data: {} });
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  client.defaults.adapter = original;
});

const USER = makeUser('teacher', { id: 7, username: 'teach', first_name: 'Ali', last_name: 'Valiyev', email: 'ali@x.uz', phone: '+998901234567' });
const file = (name, type, size = 1000) => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('validateAvatarFile', () => {
  it('turi va hajmi', () => {
    expect(validateAvatarFile(null)).toBe('');
    expect(validateAvatarFile(file('a.png', 'image/png'))).toBe('');
    expect(validateAvatarFile(file('a.webp', 'image/webp'))).toBe('');
    expect(validateAvatarFile(file('a.pdf', 'application/pdf'))).toMatch(/JPEG, PNG, GIF yoki WEBP/);
    expect(validateAvatarFile(file('a.svg', 'image/svg+xml'))).toMatch(/JPEG, PNG, GIF yoki WEBP/);
    expect(validateAvatarFile(file('a.png', 'image/png', 5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(validateAvatarFile(file('a.png', 'image/png', 5 * 1024 * 1024))).toBe('');
  });
});

describe('Profile: ma‘lumotlar formasi', () => {
  it('joriy qiymatlar bilan to‘ldiriladi, rol va login ko‘rsatiladi', () => {
    renderPage(<Profile />, { user: USER });
    expect(screen.getByRole('heading', { level: 1, name: 'Profil' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ism')).toHaveValue('Ali');
    expect(screen.getByLabelText('Email')).toHaveValue('ali@x.uz');
    expect(screen.getByText('@teach')).toBeInTheDocument();
    expect(screen.getByText("O'qituvchi")).toBeInTheDocument();
  });

  it('saqlash: JSON PUT /auth/profile/, AuthContext.setUser yangilangan profil bilan', async () => {
    const updated = { ...USER, first_name: 'Aliyev' };
    handler = () => ({ status: 200, data: updated });
    const { auth } = renderPage(<Profile />, { user: USER });
    const first = screen.getByLabelText('Ism');
    await userEvent.clear(first);
    await userEvent.type(first, 'Aliyev');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith(updated));
    expect(calls[0]).toMatchObject({ method: 'put', url: '/auth/profile/' });
    expect(calls[0].data).toEqual({ first_name: 'Aliyev', last_name: 'Valiyev', email: 'ali@x.uz', phone: '+998901234567' });
  });

  it('noto‘g‘ri email yuborilmaydi (mijoz validatsiyasi)', async () => {
    renderPage(<Profile />, { user: USER });
    const email = screen.getByLabelText('Email');
    await userEvent.clear(email);
    await userEvent.type(email, 'noto-g-ri');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription("Email noto'g'ri formatda.");
    expect(calls).toHaveLength(0);
  });

  it('server maydon xatosi (400) maydon ostida', async () => {
    handler = () => ({ status: 400, data: { phone: ['Telefon raqami noto‘g‘ri.'] } });
    renderPage(<Profile />, { user: USER });
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(screen.getByLabelText('Telefon')).toHaveAttribute('aria-invalid', 'true'));
  });

  it('umumiy xato (500) banner', async () => {
    handler = () => ({ status: 500, data: '<html>' });
    renderPage(<Profile />, { user: USER });
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
  });
});

describe('Profile: avatar', () => {
  it('yaroqsiz tur rad etiladi (so‘rov yuborilmaydi, input tozalanadi)', async () => {
    renderPage(<Profile />, { user: USER });
    const input = screen.getByLabelText('Profil rasmi');
    fireEvent.change(input, { target: { files: [file('hujjat.pdf', 'application/pdf')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/JPEG, PNG, GIF yoki WEBP/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it('5 MB dan katta rasm rad etiladi', async () => {
    renderPage(<Profile />, { user: USER });
    fireEvent.change(screen.getByLabelText('Profil rasmi'), { target: { files: [file('katta.png', 'image/png', 6 * 1024 * 1024)] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('5 MB');
  });

  it('yaroqli rasm: oldindan ko‘rish, multipart FormData bilan yuboriladi', async () => {
    const updated = { ...USER, avatar: 'http://x/media/a.png' };
    handler = () => ({ status: 200, data: updated });
    const { auth, container } = renderPage(<Profile />, { user: USER });
    const png = file('a.png', 'image/png');
    fireEvent.change(screen.getByLabelText('Profil rasmi'), { target: { files: [png] } });
    expect(URL.createObjectURL).toHaveBeenCalledWith(png);
    expect(container.querySelector('img.avatar__img')).toHaveAttribute('src', 'blob:preview');
    await userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith(updated));
    const body = calls[0].data;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('avatar')).toBe(png);
    expect(body.get('first_name')).toBe('Ali');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('"Rasmni olib tashlash" avatar:null yuboradi (faqat rasm bor bo‘lsa ko‘rinadi)', async () => {
    const withAvatar = { ...USER, avatar: 'http://x/media/a.png' };
    handler = () => ({ status: 200, data: { ...USER, avatar: null } });
    const { auth } = renderPage(<Profile />, { user: withAvatar });
    await userEvent.click(screen.getByRole('button', { name: 'Rasmni olib tashlash' }));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalled());
    expect(calls[0].data).toEqual({ avatar: null });
  });

  it('rasm yo‘q bo‘lsa "olib tashlash" tugmasi yo‘q', () => {
    renderPage(<Profile />, { user: USER });
    expect(screen.queryByRole('button', { name: 'Rasmni olib tashlash' })).toBeNull();
  });
});

describe('Profile: parolni o‘zgartirish', () => {
  const form = () => screen.getByRole('region', { name: "Parolni o'zgartirish" });
  const fill = async (old, next, confirm) => {
    const f = within(form());
    // fireEvent: har belgi uchun userEvent.type og'ir (yuklangan mashinada 20s dan oshadi)
    if (old) fireEvent.change(f.getByLabelText(/eski parol/i), { target: { value: old } });
    if (next) fireEvent.change(f.getByLabelText(/^yangi parol( \*)?$/i), { target: { value: next } });
    if (confirm) fireEvent.change(f.getByLabelText(/tasdiqlang/i), { target: { value: confirm } });
    await userEvent.click(f.getByRole('button', { name: "Parolni o'zgartirish" }));
  };

  it('validatsiya: bo‘sh maydonlar, qisqa parol, mos kelmaslik, eski bilan bir xil — so‘rov yuborilmaydi', async () => {
    renderPage(<Profile />, { user: USER });
    await fill('', '', '');
    expect(within(form()).getByLabelText(/eski parol/i)).toHaveAccessibleDescription('Eski parolni kiriting.');
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['qisqa', 'old-pass', 'abc', 'abc', /kamida 8/],
    ['mos kelmaydi', 'old-pass', 'new-pass-1', 'new-pass-2', 'Parollar mos kelmadi.'],
    ['eski bilan bir xil', 'old-pass-1', 'old-pass-1', 'old-pass-1', /eskisidan farq/],
  ])('validatsiya: %s', async (_n, old, next, confirm, message) => {
    renderPage(<Profile />, { user: USER });
    await fill(old, next, confirm);
    await waitFor(() => expect(within(form()).getAllByRole('alert').map((n) => n.textContent).join(' ')).toMatch(message));
    expect(calls).toHaveLength(0);
  });

  it('muvaffaqiyat: POST /auth/change-password/, YANGI tokenlar saqlanadi, forma tozalanadi', async () => {
    handler = () => ({ status: 200, data: { detail: "Parol o'zgartirildi.", access: 'NEW_A', refresh: 'NEW_R' } });
    renderPage(<Profile />, { user: USER });
    await fill('old-pass-1', 'new-pass-12', 'new-pass-12');
    await waitFor(() => expect(tokenStorage.getAccess()).toBe('NEW_A'));
    expect(tokenStorage.getRefresh()).toBe('NEW_R');
    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/change-password/', data: { old_password: 'old-pass-1', new_password: 'new-pass-12' } });
    await waitFor(() => expect(within(form()).getByLabelText(/eski parol/i)).toHaveValue(''));
  });

  it('server xatolari: eski parol noto‘g‘ri -> maydon ostida; tokenlar o‘zgarmaydi', async () => {
    handler = () => ({ status: 400, data: { old_password: ["Eski parol noto'g'ri."] } });
    renderPage(<Profile />, { user: USER });
    await fill('xato-parol', 'new-pass-12', 'new-pass-12');
    await waitFor(() => expect(within(form()).getByLabelText(/eski parol/i)).toHaveAccessibleDescription("Eski parol noto'g'ri."));
    expect(tokenStorage.getAccess()).toBe('OLD_A');
    expect(tokenStorage.getRefresh()).toBe('OLD_R');
  });

  it('server parol validatori xabari yangi parol ostida', async () => {
    handler = () => ({ status: 400, data: { new_password: ['This password is too common.'] } });
    renderPage(<Profile />, { user: USER });
    await fill('old-pass-1', 'password123', 'password123');
    await waitFor(() => expect(within(form()).getByLabelText(/^yangi parol( \*)?$/i)).toHaveAccessibleDescription('This password is too common.'));
  });

  it('429 (throttle) xabari banner sifatida', async () => {
    handler = () => ({ status: 429, data: { detail: 'Request was throttled.' }, headers: { 'retry-after': '30' } });
    renderPage(<Profile />, { user: USER });
    await fill('old-pass-1', 'new-pass-12', 'new-pass-12');
    expect(await within(form()).findByRole('alert')).toHaveTextContent('30 soniyadan keyin');
  });
});

describe('Profile: a11y', () => {
  it('axe violation yo‘q', async () => {
    renderPage(
      <main>
        <Profile />
      </main>,
      { user: { ...USER, avatar: 'http://x/a.png' } },
    );
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
