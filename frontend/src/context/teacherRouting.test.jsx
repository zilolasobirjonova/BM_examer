import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as subjectsApi from '../api/subjects';
import * as testsApi from '../api/tests';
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
vi.mock('../api/users', () => ({ listUsers: vi.fn(), getUserStats: vi.fn() }));
vi.mock('../api/results', () => ({ getResultsStats: vi.fn(), getTestResults: vi.fn() }));
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));
vi.mock('../api/tests', () => ({
  listTests: vi.fn(),
  getTest: vi.fn(),
  listTestQuestions: vi.fn(),
  createTest: vi.fn(),
  updateTest: vi.fn(),
  deleteTest: vi.fn(),
  activateTest: vi.fn(),
  completeTest: vi.fn(),
}));
vi.mock('../api/questions', () => ({ createQuestion: vi.fn(), updateQuestion: vi.fn(), deleteQuestion: vi.fn(), uploadQuestionImage: vi.fn(), deleteQuestionImage: vi.fn(), importQuestions: vi.fn(), IMPORT_TEMPLATE_URL: '/t', exportUrl: (id) => `/e/${id}` }));
vi.mock('../api/download', () => ({ downloadFile: vi.fn() }));

// Teacher sahifalari lazy yuklanadi — birinchi yuklash jsdom'da sekin bo'lishi mumkin.
const SLOW = { timeout: 15000 };
const TEACHER_PATHS = ['/teacher/tests', '/teacher/tests/new', '/teacher/tests/1'];
const TEST = { id: 1, title: 'Algebra', test_code: 'BM-AAA111', status: 'draft', subject: 1, subject_name: 'Mat', difficulty: 'easy', duration_minutes: 10, max_attempts: 1, show_results: 'score_only', questions_count: 0, updated_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' };
const ALL_API = [testsApi.listTests, testsApi.getTest, testsApi.listTestQuestions, testsApi.createTest, subjectsApi.listSubjects];

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  testsApi.listTests.mockResolvedValue(page([]));
  testsApi.getTest.mockResolvedValue(TEST);
  testsApi.listTestQuestions.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([]));
});

const signIn = (role) => {
  tokenStorage.setTokens({ access: 'a', refresh: 'r' });
  authApi.getProfile.mockResolvedValue(makeUser(role));
};

describe('RoleRoute: /teacher* faqat teacher uchun', () => {
  it.each(['student', 'admin'].flatMap((role) => ['/teacher', ...TEACHER_PATHS].map((path) => [role, path])))(
    '%s %s da 403 ko‘radi va API chaqirilmaydi',
    async (role, path) => {
      signIn(role);
      renderApp(path);
      expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i }, SLOW)).toBeInTheDocument();
      ALL_API.forEach((fn) => expect(fn).not.toHaveBeenCalled());
    },
  );

  it('teacher: /teacher/tests ro‘yxat, /new forma, /:id tafsilot', async () => {
    signIn('teacher');
    const { unmount } = renderApp('/teacher/tests');
    expect(await screen.findByRole('heading', { level: 1, name: 'Testlarim' }, SLOW)).toBeInTheDocument();
    unmount();
    const second = renderApp('/teacher/tests/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'Yangi test' }, SLOW)).toBeInTheDocument();
    second.unmount();
    renderApp('/teacher/tests/1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra' }, SLOW)).toBeInTheDocument();
  });

  it('teacher admin sahifalariga kira olmaydi', async () => {
    signIn('teacher');
    renderApp('/admin/tests');
    expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i }, SLOW)).toBeInTheDocument();
  });
});

describe('Sidebar (teacher)', () => {
  const sidebar = () => within(screen.getByRole('complementary', { name: 'Asosiy menyu' }));

  it('"Testlarim" haqiqiy havola, faol sahifada aria-current; "Bosh sahifa" faqat /teacher da', async () => {
    signIn('teacher');
    renderApp('/teacher/tests');
    await screen.findByRole('heading', { level: 1, name: 'Testlarim' }, SLOW);
    expect(sidebar().getByRole('link', { name: 'Testlarim' })).toHaveAttribute('href', '/teacher/tests');
    expect(sidebar().getByRole('link', { name: 'Testlarim' })).toHaveAttribute('aria-current', 'page');
    expect(sidebar().getByRole('link', { name: 'Bosh sahifa' })).not.toHaveAttribute('aria-current');
  });

  it('"Testlarim" ichki sahifalarda (/new, /:id) ham faol', async () => {
    signIn('teacher');
    renderApp('/teacher/tests/new');
    await screen.findByRole('heading', { level: 1, name: 'Yangi test' }, SLOW);
    expect(sidebar().getByRole('link', { name: 'Testlarim' })).toHaveAttribute('aria-current', 'page');
  });

  it('"Savol banki" va "Natijalar" o‘chirilgan va "Bosqich 5b" belgisi bilan', async () => {
    signIn('teacher');
    renderApp('/teacher');
    await screen.findByRole('heading', { name: "O'qituvchi paneli" });
    expect(sidebar().queryByRole('link', { name: /Savol banki/ })).not.toBeInTheDocument();
    expect(sidebar().queryByRole('link', { name: /Natijalar/ })).not.toBeInTheDocument();
    expect(sidebar().getByText('Savol banki').closest('[aria-disabled="true"]')).toHaveTextContent('Bosqich 5b');
    expect(sidebar().getByText('Natijalar').closest('[aria-disabled="true"]')).toHaveTextContent('Bosqich 5b');
  });
});

describe('Teacher dashboard', () => {
  it('placeholder saqlanadi va "Yangi test" tezkor havolasi bor', async () => {
    const user = userEvent.setup();
    signIn('teacher');
    renderApp('/teacher');
    expect(await screen.findByRole('heading', { name: "O'qituvchi paneli" })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Yangi test' });
    expect(link).toHaveAttribute('href', '/teacher/tests/new');
    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: 'Yangi test' }, SLOW)).toBeInTheDocument();
  });
});
