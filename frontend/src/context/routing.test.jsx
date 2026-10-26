import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import { makeUser, renderApp } from '../test/renderApp';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

// Admin dashboard statistikasi: bu testlar faqat yo'naltirishni tekshiradi, shuning uchun hech qachon tugamaydigan so'rov.
vi.mock('../api/users', () => ({ getUserStats: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/results', () => ({ getResultsStats: vi.fn(() => new Promise(() => {})), getMyResults: vi.fn(() => new Promise(() => {})) }));
// O'quvchi dashboard'i (/student) — yo'naltirish testlari uchun tugamaydigan so'rovlar.
vi.mock('../api/studentTests', () => ({ listStudentTests: vi.fn(() => new Promise(() => {})) }));

// Admin sahifalari lazy yuklanadi (recharts) — birinchi yuklash jsdom'da sekinroq.
const SLOW = { timeout: 15000 };

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('ProtectedRoute', () => {
  it('anonim foydalanuvchi /admin dan /login ga yo‘naltiriladi', async () => {
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(authApi.getProfile).not.toHaveBeenCalled();
  });

  it('anonim "/" — /login ga EMAS, ommaviy landing (Bosqich 14b)', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'BM Examer' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /tizimga kirish/i })).toBeNull();
    expect(authApi.getProfile).not.toHaveBeenCalled();
  });
});

describe('sessiyani tiklash', () => {
  it('token bor -> profil olinadi va rolga mos sahifa chiqadi ("/" -> /student)', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('student'));

    renderApp('/');

    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" })).toBeInTheDocument();
    expect(authApi.getProfile).toHaveBeenCalled();
  });

  it('profil 401 bersa — tokenlar tozalanadi va /login ko‘rsatiladi', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockRejectedValue({ isAxiosError: true, response: { status: 401, data: {} } });

    renderApp('/teacher');

    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(tokenStorage.getAccess()).toBeNull();
  });
});

describe('RoleRoute', () => {
  it('student /admin ga kira olmaydi (403)', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('student'));

    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin panel' })).not.toBeInTheDocument();
  });

  it('teacher o‘z panelini ko‘radi, admin panelini emas', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('teacher'));

    renderApp('/teacher');
    expect(await screen.findByRole('heading', { name: "O'qituvchi paneli" })).toBeInTheDocument();
  });

  it('admin /admin ni ko‘radi', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('admin'));

    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Admin panel' }, SLOW)).toBeInTheDocument();
  });

  it('noma‘lum yo‘l — 404', async () => {
    renderApp('/yo-q-sahifa');
    expect(await screen.findByRole('heading', { name: /sahifa topilmadi/i })).toBeInTheDocument();
  });
});

describe('PublicOnlyRoute', () => {
  it('kirgan foydalanuvchi /login ga kira olmaydi -> o‘z paneliga', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('teacher'));

    renderApp('/login');

    expect(await screen.findByRole('heading', { name: "O'qituvchi paneli" })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /tizimga kirish/i })).not.toBeInTheDocument();
  });
});

describe('login / logout oqimi', () => {
  it('login -> rolga mos sahifa, tokenlar saqlanadi; logout -> /login va tokenlar o‘chadi', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({ access: 'A1', refresh: 'R1', user: makeUser('admin') });

    renderApp('/login');
    await user.type(await screen.findByLabelText(/^login/i), 'admin1');
    await user.type(screen.getByLabelText(/^parol( \*)?$/i), 'secret-pass');
    await user.click(screen.getByRole('button', { name: /^kirish$/i }));

    expect(await screen.findByRole('heading', { name: 'Admin panel' }, SLOW)).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith('admin1', 'secret-pass');
    expect(tokenStorage.getAccess()).toBe('A1');
    expect(tokenStorage.getRefresh()).toBe('R1');

    await user.click(screen.getByRole('button', { name: /admin1/i }));
    await user.click(await screen.findByRole('button', { name: /^chiqish$/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument());
    expect(tokenStorage.getAccess()).toBeNull();
    expect(tokenStorage.getRefresh()).toBeNull();
  });
});
