import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import tokenStorage from '../../api/tokenStorage';
import * as authApi from '../../api/auth';
import { makeUser, renderApp } from '../../test/renderApp';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('react-hot-toast', async () => {
  const actual = await vi.importActual('react-hot-toast');
  return { ...actual, default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) };
});
vi.mock('../../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

function fill() {
  fireEvent.change(screen.getByLabelText(/^login/i), { target: { value: 'ali' } });
  fireEvent.change(screen.getByLabelText(/^parol \*/i), { target: { value: 'abc12345!' } });
  fireEvent.change(screen.getByLabelText(/parolni takrorlang/i), { target: { value: 'abc12345!' } });
}

describe('Register: o‘qituvchi so‘rovi oqimi', () => {
  it('rol yorliqlari va o‘qituvchi tanlanganda tushuntirish matni', async () => {
    renderApp('/register');
    expect(await screen.findByRole('radio', { name: /o'quvchi/i })).toBeChecked();
    expect(screen.queryByText(/admin tasdiqlagach o'qituvchi bo'lasiz/)).toBeNull();
    const teacher = screen.getByRole('radio', { name: /o'qituvchi bo'lish uchun so'rov yuborish/i });
    await userEvent.click(teacher);
    const note = screen.getByText(/Dastlab o'quvchi sifatida kirasiz; admin tasdiqlagach o'qituvchi bo'lasiz\./);
    expect(teacher).toHaveAccessibleDescription(expect.stringContaining('Dastlab'));
    expect(note).toBeInTheDocument();
  });

  it('teacher yuboriladi, backend student qaytaradi: /student ga o‘tadi, so‘rov yuborilgani haqida toast', async () => {
    authApi.register.mockResolvedValue({ id: 5, username: 'ali', role: 'student', teacher_request: 'pending' });
    authApi.login.mockResolvedValue({ access: 'A', refresh: 'R', user: makeUser('student', { username: 'ali', teacher_request: 'pending' }) });
    renderApp('/register');
    await userEvent.click(await screen.findByRole('radio', { name: /o'qituvchi bo'lish/i }));
    fill();
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));

    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(authApi.register).toHaveBeenCalledWith({ username: 'ali', password: 'abc12345!', role: 'teacher' });
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/so'rovingiz yuborildi.*o'quvchi sifatida.*admin tasdiqlagach/i), expect.anything());
  });

  it('oddiy o‘quvchi: odatiy toast (so‘rov haqida gap yo‘q)', async () => {
    authApi.register.mockResolvedValue({ id: 5, username: 'ali', role: 'student', teacher_request: '' });
    authApi.login.mockResolvedValue({ access: 'A', refresh: 'R', user: makeUser('student', { username: 'ali' }) });
    renderApp('/register');
    await screen.findByRole('radio', { name: /o'quvchi/i });
    fill();
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Ro'yxatdan o'tdingiz. Xush kelibsiz!");
  });

  it('teacher so‘rovi + avto-login yiqilsa: /login va "so‘rovingiz yuborildi" xabari', async () => {
    authApi.register.mockResolvedValue({ id: 5, teacher_request: 'pending' });
    authApi.login.mockRejectedValue({ isAxiosError: true, code: 'ERR_NETWORK' });
    renderApp('/register');
    await userEvent.click(await screen.findByRole('radio', { name: /o'qituvchi bo'lish/i }));
    fill();
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/o'qituvchi so'rovingiz yuborildi/i), expect.anything());
  });

  it('a11y: o‘qituvchi tanlangan holat axe violation siz', async () => {
    const { container } = renderApp('/register');
    await userEvent.click(await screen.findByRole('radio', { name: /o'qituvchi bo'lish/i }));
    const violations = await axeViolations(container, { region: true });
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
