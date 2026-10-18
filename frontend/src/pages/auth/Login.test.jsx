import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../../api/tokenStorage';
import * as authApi from '../../api/auth';
import { renderApp } from '../../test/renderApp';

vi.mock('../../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

const axiosErr = (status, data) => ({ isAxiosError: true, response: { status, data } });

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('Login formasi', () => {
  it('bo‘sh yuborilsa maydon xatolari ko‘rsatiladi va API chaqirilmaydi', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    await user.click(await screen.findByRole('button', { name: /^kirish$/i }));

    expect(screen.getByText('Login kiritilishi shart.')).toBeInTheDocument();
    expect(screen.getByText('Parol kiritilishi shart.')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^login/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('401 (noto‘g‘ri login/parol) -> tushunarli xabar, tugma qayta faol', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValue(axiosErr(401, { detail: 'No active account found with the given credentials' }));
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^login/i), 'x');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'y');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Login yoki parol noto'g'ri.");
    expect(screen.getByRole('button', { name: /^kirish$/i })).toBeEnabled();
  });

  it('backend maydon xatolari (400) maydon ostida ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValue(axiosErr(400, { username: ['Bu maydon to‘ldirilishi shart.'] }));
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^login/i), 'x');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'y');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByText('Bu maydon to‘ldirilishi shart.')).toBeInTheDocument();
  });

  it('tarmoq xatosi umumiy xabar sifatida ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValue({ isAxiosError: true, request: {}, message: 'Network Error' });
    renderApp('/login');

    await user.type(await screen.findByLabelText(/^login/i), 'x');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'y');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/serverga ulanib bo'lmadi/i);
  });

  it('parol ko‘rsatish/yashirish tugmasi ishlaydi', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    const input = await screen.findByLabelText(/^parol( \*)?$/i);
    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /parolni ko'rsatish/i }));
    expect(input).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: /parolni yashirish/i }));
    expect(input).toHaveAttribute('type', 'password');
  });
});

describe('Register formasi', () => {
  it('parollar mos kelmasa xato; backend maydon xatosi ko‘rsatiladi', async () => {
    const user = userEvent.setup();
    authApi.register.mockRejectedValue(axiosErr(400, { username: ['Bu login band.'] }));
    renderApp('/register');

    await user.type(await screen.findByLabelText(/^login/i), 'ali');
    await user.type(screen.getByLabelText(/^parol \*/i), 'abc12345!');
    await user.type(screen.getByLabelText(/parolni takrorlang/i), 'boshqa');
    await user.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    expect(screen.getByText('Parollar mos kelmadi.')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/parolni takrorlang/i));
    await user.type(screen.getByLabelText(/parolni takrorlang/i), 'abc12345!');
    await user.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));

    expect(await screen.findByText('Bu login band.')).toBeInTheDocument();
    expect(authApi.register).toHaveBeenCalledWith({ username: 'ali', password: 'abc12345!', role: 'student' });
  });

  it('o‘qituvchi rolini tanlash payload ga tushadi', async () => {
    const user = userEvent.setup();
    authApi.register.mockResolvedValue({});
    authApi.login.mockResolvedValue({ access: 'A', refresh: 'R', user: { id: 2, username: 'ali', role: 'student', teacher_request: 'pending' } });
    renderApp('/register');

    await user.click(await screen.findByRole('radio', { name: /o'qituvchi/i }));
    fireEvent.change(screen.getByLabelText(/^login/i), { target: { value: 'ali' } });
    fireEvent.change(screen.getByLabelText(/^parol \*/i), { target: { value: 'abc12345!' } });
    fireEvent.change(screen.getByLabelText(/parolni takrorlang/i), { target: { value: 'abc12345!' } });
    await user.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));

    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(authApi.register).toHaveBeenCalledWith({ username: 'ali', password: 'abc12345!', role: 'teacher' });
    expect(authApi.login).toHaveBeenCalledWith('ali', 'abc12345!');
  });
});

describe('429 (throttle) xabari', () => {
  const throttled = (retry) => ({
    isAxiosError: true,
    response: { status: 429, data: { detail: 'Request was throttled.', code: 'throttled' }, headers: retry ? { 'retry-after': retry } : {} },
  });

  it('Login: Retry-After bilan oвЂzbekcha xabar, forma qayta faol', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValue(throttled('42'));
    renderApp('/login');
    await user.type(await screen.findByLabelText(/^login/i), 'x');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'y');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Juda ko'p urinish. 42 soniyadan keyin qayta urinib ko'ring.");
    expect(screen.getByRole('button', { name: /^kirish$/i })).toBeEnabled();
  });

  it('Register: Retry-After siz umumiy xabar', async () => {
    const user = userEvent.setup();
    authApi.register.mockRejectedValue(throttled());
    renderApp('/register');
    await user.type(await screen.findByLabelText(/^login/i), 'ali');
    await user.type(screen.getByLabelText(/^parol \*/i), 'abc12345!');
    await user.type(screen.getByLabelText(/parolni takrorlang/i), 'abc12345!');
    await user.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.");
  });
});

