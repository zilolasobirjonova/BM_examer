import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as studentApi from '../api/studentTests';
import * as resultsApi from '../api/results';
import * as subjectsApi from '../api/subjects';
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
vi.mock('../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));
vi.mock('../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn(), getLeaderboard: vi.fn(), getResultsStats: vi.fn() }));
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn() }));

const SLOW = { timeout: 15000 };
const STUDENT_PATHS = ['/student', '/student/tests', '/student/tests/1', '/student/tests/1/leaderboard', '/student/results', '/student/results/1', '/student/take/1'];
const ALL_API = [studentApi.listStudentTests, studentApi.getStudentTest, studentApi.startTest, resultsApi.getMyResults, resultsApi.getAttemptResult, resultsApi.getLeaderboard];
const TEST = { id: 1, title: 'Algebra', test_code: 'BM-AAA111', subject_name: 'Mat', created_by_name: 't1', difficulty: 'easy', duration_minutes: 10, max_attempts: 0, my_attempts_count: 0, show_results: 'score_only', questions_count: 4 };

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  tokenStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([TEST]));
  studentApi.getStudentTest.mockResolvedValue(TEST);
  resultsApi.getMyResults.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([]));
});

const signIn = (role) => {
  tokenStorage.setTokens({ access: 'a', refresh: 'r' });
  authApi.getProfile.mockResolvedValue(makeUser(role));
};

describe('RoleRoute: /student* faqat student uchun', () => {
  it.each(['teacher', 'admin'].flatMap((role) => STUDENT_PATHS.map((path) => [role, path])))('%s %s da 403 ko‘radi va API chaqirilmaydi', async (role, path) => {
    signIn(role);
    renderApp(path);
    expect(await screen.findByRole('heading', { name: /ruxsat yo'q/i }, SLOW)).toBeInTheDocument();
    ALL_API.forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('test yechish sahifasi (/student/take/:id) teacher uchun AppLayout’siz 403', async () => {
    signIn('teacher');
    renderApp('/student/take/1');
    await screen.findByRole('heading', { name: /ruxsat yo'q/i }, SLOW);
    expect(screen.queryByLabelText('Asosiy menyu')).not.toBeInTheDocument();
  });
});

describe('student marshrutlari', () => {
  it('/student dashboard, sidebar: Bosh sahifa, Testlar va Natijalarim haqiqiy havola (o‘chirilgan belgi yo‘q)', async () => {
    signIn('student');
    renderApp('/student');
    expect(await screen.findByRole('heading', { level: 1, name: "O'quvchi paneli" }, SLOW)).toBeInTheDocument();
    const side = screen.getByLabelText('Asosiy menyu');
    expect(within(side).getByRole('link', { name: 'Bosh sahifa' })).toHaveAttribute('aria-current', 'page');
    expect(within(side).getByRole('link', { name: 'Testlar' })).toHaveAttribute('href', '/student/tests');
    const results = within(side).getByRole('link', { name: 'Natijalarim' });
    expect(results).toHaveAttribute('href', '/student/results');
    expect(results).not.toHaveAttribute('aria-current');
    expect(within(side).queryByText('Bosqich 6b')).not.toBeInTheDocument();
    expect(side.querySelector('[aria-disabled="true"]')).toBeNull();
  });

  it('/student/results va /student/results/:id da "Natijalarim" faol (aria-current), "Testlar" emas', async () => {
    signIn('student');
    resultsApi.getAttemptResult.mockResolvedValue({ id: 1, test: 1, test_title: 'Algebra', attempt_number: 1, score: 1, max_score: 2, percentage: 50, total_questions: 2, answers_locked: false, show_results: 'score_only', finished_at: '2026-01-01T10:00:00Z' });
    const { unmount } = renderApp('/student/results');
    expect(await screen.findByRole('heading', { level: 1, name: 'Natijalarim' }, SLOW)).toBeInTheDocument();
    let side = screen.getByLabelText('Asosiy menyu');
    expect(within(side).getByRole('link', { name: 'Natijalarim' })).toHaveAttribute('aria-current', 'page');
    expect(within(side).getByRole('link', { name: 'Testlar' })).not.toHaveAttribute('aria-current');
    unmount();
    renderApp('/student/results/1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra' }, SLOW)).toBeInTheDocument();
    side = screen.getByLabelText('Asosiy menyu');
    expect(within(side).getByRole('link', { name: 'Natijalarim' })).toHaveAttribute('aria-current', 'page');
  });

  it('/student/tests/:id/leaderboard: ota-bo‘lim "Testlar" faol', async () => {
    signIn('student');
    resultsApi.getLeaderboard.mockResolvedValue({ count: 0, results: [], test: { id: 1, title: 'Algebra', test_code: 'BM-AAA111' } });
    renderApp('/student/tests/1/leaderboard');
    expect(await screen.findByRole('heading', { level: 1, name: 'Reyting' }, SLOW)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Asosiy menyu')).getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
  });

  it('/student/tests: Testlar havolasi faol (aria-current), /student/tests/:id da ham', async () => {
    signIn('student');
    const { unmount } = renderApp('/student/tests');
    expect(await screen.findByRole('heading', { level: 1, name: 'Testlar' }, SLOW)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Asosiy menyu')).getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
    unmount();
    renderApp('/student/tests/1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra' }, SLOW)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Asosiy menyu')).getByRole('link', { name: 'Testlar' })).toHaveAttribute('aria-current', 'page');
  });

  it('/student/take/:id belgisiz -> test tafsilotiga qaytariladi, start chaqirilmaydi', async () => {
    signIn('student');
    renderApp('/student/take/1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra' }, SLOW)).toBeInTheDocument();
    expect(studentApi.startTest).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Asosiy menyu')).toBeInTheDocument(); // AppLayout qaytdi
  });
});
