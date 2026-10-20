import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as usersApi from '../api/users';
import * as subjectsApi from '../api/subjects';
import * as testsApi from '../api/tests';
import * as resultsApi from '../api/results';
import { makeUser, renderApp } from '../test/renderApp';
import { page } from '../test/renderPage';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));
vi.mock('../api/users', () => ({ listUsers: vi.fn(), getUserStats: vi.fn(), updateUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn(), updateSubject: vi.fn(), deleteSubject: vi.fn() }));
vi.mock('../api/tests', () => ({ listTests: vi.fn(), getTest: vi.fn(), listTestQuestions: vi.fn() }));
vi.mock('../api/results', () => ({ getResultsStats: vi.fn(), getTestResults: vi.fn() }));

// Admin sahifalari lazy yuklanadi — birinchi yuklash jsdom'da sekin bo'lishi mumkin.
const SLOW = { timeout: 15000 };
const ADMIN_PATHS = ['/admin', '/admin/users', '/admin/subjects', '/admin/tests', '/admin/tests/1'];
const ALL_API = [usersApi.listUsers, usersApi.getUserStats, subjectsApi.listSubjects, testsApi.listTests, testsApi.getTest, resultsApi.getResultsStats];

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  usersApi.listUsers.mockResolvedValue(page([]));
  usersApi.getUserStats.mockResolvedValue({ total: 0, active: 0, inactive: 0, by_role: { admin: 0, teacher: 0, student: 0 }, new_last_30_days: 0 });
  subjectsApi.listSubjects.mockResolvedValue(page([]));
  testsApi.listTests.mockResolvedValue(page([]));
  testsApi.getTest.mockResolvedValue({ id: 1, title: 'T', test_code: 'BM-1', status: 'draft', difficulty: 'easy', duration_minutes: 1, max_attempts: 1, created_at: '2026-01-01T00:00:00Z' });
  testsApi.listTestQuestions.mockResolvedValue(page([]));
  resultsApi.getResultsStats.mockResolvedValue({ tests: { total: 0, draft: 0, active: 0, completed: 0 }, attempts: 0, students: 0, avg_percentage: 0, score_distribution: {}, per_test: [] });
  resultsApi.getTestResults.mockResolvedValue(page([], { summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 0 } }));
});

const signIn = (role) => {
  tokenStorage.setTokens({ access: 'a', refresh: 'r' });
  authApi.getProfile.mockResolvedValue(makeUser(role));
};

describe('RoleRoute: /admin* faqat admin uchun', () => {
  it.each(['teacher', 'student'].flatMap((role) => ADMIN_PATHS.map((path) => [role, path])))('%s %s da 403 ko‘radi va API chaqirilmaydi', async (role, path) => {
    signIn(role);
    renderApp(path);
    expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i })).toBeInTheDocument();
    ALL_API.forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('anonim /admin/users dan /login ga yo‘naltiriladi', async () => {
    renderApp('/admin/users');
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
    expect(usersApi.listUsers).not.toHaveBeenCalled();
  });

  it('admin barcha admin sahifalarini ko‘radi', async () => {
    signIn('admin');
    const { unmount } = renderApp('/admin/users');
    expect(await screen.findByRole('heading', { name: 'Foydalanuvchilar', level: 1 }, SLOW)).toBeInTheDocument();
    unmount();
    const second = renderApp('/admin/subjects');
    expect(await screen.findByRole('heading', { name: 'Fanlar', level: 1 }, SLOW)).toBeInTheDocument();
    second.unmount();
    const third = renderApp('/admin/tests');
    expect(await screen.findByRole('heading', { name: 'Testlar monitoringi', level: 1 }, SLOW)).toBeInTheDocument();
    third.unmount();
    renderApp('/admin/tests/1');
    expect(await screen.findByRole('heading', { name: 'T', level: 1 }, SLOW)).toBeInTheDocument();
    expect(testsApi.getTest.mock.calls[0][0]).toBe('1');
  });
});

describe('Sidebar (admin)', () => {
  it('haqiqiy linklar bor, "Bosqich 4" belgisi yo‘q, faol link aria-current="page"', async () => {
    signIn('admin');
    renderApp('/admin/subjects');
    await screen.findByRole('heading', { name: 'Fanlar', level: 1 }, SLOW);
    const nav = screen.getByRole('navigation');
    const hrefs = Object.fromEntries(within(nav).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]));
    expect(hrefs).toEqual({
      'Bosh sahifa': '/admin',
      Foydalanuvchilar: '/admin/users',
      Fanlar: '/admin/subjects',
      Testlar: '/admin/tests',
      Sinflar: '/admin/classes',
      Bildirishnomalar: '/notifications',
    });
    expect(within(nav).getByRole('link', { name: 'Fanlar' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Bosh sahifa' })).not.toHaveAttribute('aria-current');
    expect(screen.queryByText('Bosqich 4')).toBeNull();
  });

  it('test tafsiloti sahifasida "Testlar" linki faol qoladi', async () => {
    signIn('admin');
    renderApp('/admin/tests/1');
    await screen.findByRole('heading', { name: 'T', level: 1 }, SLOW);
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
  });

  it('linkni bosish sahifani almashtiradi', async () => {
    signIn('admin');
    renderApp('/admin');
    await screen.findByRole('heading', { name: 'Admin panel' }, SLOW);
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Foydalanuvchilar' }));
    expect(await screen.findByRole('heading', { name: 'Foydalanuvchilar', level: 1 }, SLOW)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Foydalanuvchilar | BM Examer'));
  });
});

describe('Profil marshruti (hamma rollar)', () => {
  it.each(['admin', 'teacher', 'student'])('%s: foydalanuvchi menyusidagi "Profil" linki /profile ga olib boradi', async (role) => {
    signIn(role);
    renderApp(`/${role}`);
    await userEvent.click(await screen.findByRole('button', { name: /foydalanuvchi menyusi/i }, SLOW));
    const link = await screen.findByRole('link', { name: 'Profil' });
    expect(link).toHaveAttribute('href', '/profile');
    await userEvent.click(link);
    expect(await screen.findByRole('heading', { name: 'Profil', level: 1 }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /foydalanuvchi menyusi/i, expanded: true })).toBeNull();
    await waitFor(() => expect(document.title).toBe('Profil | BM Examer'));
  });

  it('anonim /profile dan /login ga', async () => {
    renderApp('/profile');
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
  });
});
