import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as classesApi from '../api/classes';
import * as testsApi from '../api/tests';
import * as usersApi from '../api/users';
import { makeUser, renderApp } from '../test/renderApp';
import { page } from '../test/renderPage';
import { NAV_ITEMS } from '../components/layout/navItems';
import { loaderNameFor } from '../utils/prefetchRoute';
import { skeletonVariantFor } from '../utils/routeSkeleton';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));
vi.mock('../api/classes', () => ({
  listClasses: vi.fn(),
  getClass: vi.fn(),
  listStudents: vi.fn(),
  createClass: vi.fn(),
  updateClass: vi.fn(),
  deleteClass: vi.fn(),
  addStudents: vi.fn(),
  removeStudent: vi.fn(),
  removeStudents: vi.fn(),
}));
vi.mock('../api/users', () => ({ listUsers: vi.fn(), getUserStats: vi.fn() }));
vi.mock('../api/tests', () => ({ listTests: vi.fn() }));

const SLOW = { timeout: 15000 };
const CLASS = { id: 1, name: '9-A', description: '', owner: 1, owner_name: 'Ustoz', students_count: 0, tests_count: 0, created_at: '2026-01-01T00:00:00Z' };
const PATHS = ['/teacher/classes', '/teacher/classes/1', '/admin/classes', '/admin/classes/1'];
const ALL_API = [classesApi.listClasses, classesApi.getClass, classesApi.listStudents, usersApi.listUsers, testsApi.listTests];

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  classesApi.listClasses.mockResolvedValue(page([CLASS]));
  classesApi.getClass.mockResolvedValue(CLASS);
  classesApi.listStudents.mockResolvedValue(page([]));
  usersApi.listUsers.mockResolvedValue(page([]));
  testsApi.listTests.mockResolvedValue(page([]));
});

const signIn = (role) => {
  tokenStorage.setTokens({ access: 'a', refresh: 'r' });
  authApi.getProfile.mockResolvedValue(makeUser(role));
};

describe('RoleRoute: sinflar sahifalari', () => {
  it.each([
    ['student', '/teacher/classes'],
    ['student', '/teacher/classes/1'],
    ['admin', '/teacher/classes'],
    ['teacher', '/admin/classes'],
    ['teacher', '/admin/classes/1'],
    ['student', '/admin/classes'],
  ])('%s %s da 403 ko‘radi va API chaqirilmaydi', async (role, path) => {
    signIn(role);
    renderApp(path);
    expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i }, SLOW)).toBeInTheDocument();
    ALL_API.forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('teacher: ro‘yxat va tafsilot; sidebar "Sinflar" faol (aria-current), tafsilotda ham', async () => {
    signIn('teacher');
    const { unmount } = renderApp('/teacher/classes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sinflar' }, SLOW)).toBeInTheDocument();
    const nav = screen.getByRole('complementary', { name: 'Asosiy menyu' });
    expect(within(nav).getByRole('link', { name: 'Sinflar' })).toHaveAttribute('aria-current', 'page');
    unmount();
    renderApp('/teacher/classes/1');
    expect(await screen.findByRole('heading', { level: 1, name: '9-A' }, SLOW)).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: 'Asosiy menyu' })).getByRole('link', { name: 'Sinflar' })).toHaveAttribute('aria-current', 'page');
  });

  it('admin: /admin/classes va /admin/classes/:id; sidebar "Sinflar"', async () => {
    signIn('admin');
    const { unmount } = renderApp('/admin/classes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sinflar' }, SLOW)).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: 'Asosiy menyu' })).getByRole('link', { name: 'Sinflar' })).toHaveAttribute('href', '/admin/classes');
    unmount();
    renderApp('/admin/classes/1');
    expect(await screen.findByRole('heading', { level: 1, name: '9-A' }, SLOW)).toBeInTheDocument();
  });
});

describe('navigatsiya jadvallari', () => {
  it('teacher va admin sidebar\'ida "Sinflar" havolasi bor, student\'da yo‘q', () => {
    expect(NAV_ITEMS.teacher.find((i) => i.label === 'Sinflar').to).toBe('/teacher/classes');
    expect(NAV_ITEMS.admin.find((i) => i.label === 'Sinflar').to).toBe('/admin/classes');
    expect(NAV_ITEMS.student.some((i) => i.label === 'Sinflar')).toBe(false);
  });

  it.each(PATHS)('%s uchun prefetch/skeleton moslashgan', (path) => {
    expect(loaderNameFor(path)).toMatch(/Class/);
    expect(skeletonVariantFor(path)).toBe(path.endsWith('1') ? 'detail' : 'table');
  });
});
