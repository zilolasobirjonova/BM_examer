import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as certApi from '../api/certificates';
import { BOOT_ERROR_MESSAGE, BOOT_RETRY_DELAYS } from './auth-context';
import { makeUser, renderApp } from '../test/renderApp';
import { axeViolations, formatViolations } from '../test/axe';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));
vi.mock('../api/users', () => ({ getUserStats: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/results', () => ({ getResultsStats: vi.fn(() => new Promise(() => {})), getMyResults: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/studentTests', () => ({ listStudentTests: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/certificates', async () => {
  const actual = await vi.importActual('../api/certificates');
  return { ...actual, verifyCertificate: vi.fn() };
});

const SLOW = { timeout: 15000 };

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  BOOT_RETRY_DELAYS[0] = 1; // ilova ishga tushishidagi qayta urinishlar tez bo'lsin
  BOOT_RETRY_DELAYS[1] = 1;
});

describe('ommaviy marshrutlar (Bosqich 14b)', () => {
  it('anonim "/" -> landing; profil so\'ralmaydi; /login ga yo\'naltirilmaydi', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'BM Examer' }, SLOW)).toBeInTheDocument();
    expect(authApi.getProfile).not.toHaveBeenCalled();
    expect(screen.getAllByRole('link', { name: 'Kirish' })[0]).toHaveAttribute('href', '/login');
  });

  it('landing: "Kirish" bosilsa login sahifasi ochiladi', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    renderApp('/');
    const hero = await screen.findByRole('region', { name: 'BM Examer' }, SLOW);
    await userEvent.click(hero.querySelector('a[href="/login"]'));
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
  });

  it.each([
    ['/about', 'Biz haqimizda'],
    ['/guide', "Yo'riqnoma"],
    ['/verify', 'Sertifikatni tekshirish'],
  ])('anonim %s ochiladi (login talab qilinmaydi)', async (path, title) => {
    renderApp(path);
    expect(await screen.findByRole('heading', { level: 1, name: title }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /tizimga kirish/i })).toBeNull();
    expect(authApi.getProfile).not.toHaveBeenCalled();
  });

  it('/verify/:code ommaviy: anonim ko\'radi va API faqat verify ga ketadi', async () => {
    certApi.verifyCertificate.mockResolvedValue({ valid: true, student_name: 'Ali Valiyev', test_title: 'Algebra', score: 8, max_score: 10, percentage: 80 });
    renderApp('/verify/ABCDE23456');
    expect(await screen.findByText('Sertifikat haqiqiy', {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText('Ali Valiyev')).toBeInTheDocument();
    expect(authApi.getProfile).not.toHaveBeenCalled();
  });

  it('kirgan foydalanuvchi "/" da o\'z paneliga yo\'naltiriladi (landing ko\'rinmaydi)', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('student'));
    renderApp('/');
    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'BM Examer' })).toBeNull();
  });

  it('kirgan foydalanuvchi /about ni ham ko\'radi (yo\'naltirilmaydi), sarlavhada "Panelga o\'tish"', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('teacher'));
    renderApp('/about');
    expect(await screen.findByRole('heading', { level: 1, name: 'Biz haqimizda' }, SLOW)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: "Panelga o'tish" })).toHaveAttribute('href', '/teacher');
  });

  it('majburiy parol almashtirish: "/" -> /change-password (landing emas)', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('student', { must_change_password: true }));
    renderApp('/');
    expect(await screen.findByRole('heading', { name: /parol/i }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'BM Examer' })).toBeNull();
  });

  it('tokenlar bor, lekin server o\'chiq (5xx): landing emas, "Qayta urinish" holati', async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockRejectedValue({ isAxiosError: true, response: { status: 503, data: {} } });
    renderApp('/');
    expect(await screen.findByText(BOOT_ERROR_MESSAGE, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /qayta urinish/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'BM Examer' })).toBeNull();
  });

  it('/login, /register — mehmon uchun avvalgidek', async () => {
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
  });

  it('a11y (axe): to\'liq ilova ichida landing', async () => {
    const { container } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'BM Examer' }, SLOW);
    const v = await axeViolations(container, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});
