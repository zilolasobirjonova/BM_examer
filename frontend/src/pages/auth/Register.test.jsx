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

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('Register: avto-login xatosi fallback', () => {
  it('ro‘yxatdan o‘tdi, lekin avto-kirish yiqildi -> /login ga yo‘naltiriladi ("Endi tizimga kiring"), tokenlar yo‘q', async () => {
    authApi.register.mockResolvedValue({});
    authApi.login.mockRejectedValue({ isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' });
    renderApp('/register');

    fireEvent.change(await screen.findByLabelText(/^login/i), { target: { value: 'ali' } });
    fireEvent.change(screen.getByLabelText(/^parol \*/i), { target: { value: 'abc12345!' } });
    fireEvent.change(screen.getByLabelText(/parolni takrorlang/i), { target: { value: 'abc12345!' } });
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));

    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(authApi.register).toHaveBeenCalledTimes(1);
    expect(authApi.login).toHaveBeenCalledWith('ali', 'abc12345!');
    expect(await screen.findByText(/endi tizimga kiring/i)).toBeInTheDocument();
    expect(tokenStorage.hasSession()).toBe(false);
  });
});
