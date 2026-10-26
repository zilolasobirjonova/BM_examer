import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import Landing from '../pages/public/Landing';
import About from '../pages/public/About';
import Guide from '../pages/public/Guide';
import VerifyCertificate from '../pages/public/VerifyCertificate';
import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';
import ChangePassword from '../pages/auth/ChangePassword';
import StudentDashboard from '../pages/student/StudentDashboard';
import StudentTests from '../pages/student/StudentTests';
import StudentTestDetail from '../pages/student/StudentTestDetail';
import StudentResults from '../pages/student/StudentResults';
import StudentResult from '../pages/student/StudentResult';
import StudentLeaderboard from '../pages/student/StudentLeaderboard';
import ExamSession from '../pages/student/take/ExamSession';
import Profile from '../pages/Profile';
import Notifications from '../pages/Notifications';
import NotFound from '../pages/NotFound';
import Navbar from '../components/layout/Navbar';
import Sidebar from '../components/layout/Sidebar';
import Footer from '../components/layout/Footer';
import { Modal, Pagination } from '../components/common';
import { NotificationsContext } from '../context/notifications-context';
import * as studentApi from '../api/studentTests';
import * as resultsApi from '../api/results';
import * as subjectsApi from '../api/subjects';
import * as notifApi from '../api/notifications';
import { buildSession } from '../utils/examSession';
import { makeUser } from '../test/renderApp';
import { page, renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';
import { setLanguage } from './core';

// Rus va ingliz tilida asosiy sahifalar: matn tilga mos, uz matni qolmagan, axe 0 buzilish.
vi.mock('../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
  saveAnswer: vi.fn(),
  submitTest: vi.fn(),
  registerTabSwitch: vi.fn(),
}));
vi.mock('../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn(), getLeaderboard: vi.fn() }));
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../api/certificates', async () => {
  const actual = await vi.importActual('../api/certificates');
  return { ...actual, verifyCertificate: vi.fn(), downloadCertificate: vi.fn() };
});
vi.mock('../api/notifications', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  getUnreadCount: vi.fn(),
  deleteNotification: vi.fn(),
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast, Toaster: () => null };
});

// Uzbekcha qolgan matn belgilari: o'/g' (apostrof/ʻ/‘) va tipik so'zlar. Test ma'lumotlari (Algebra, Math...) uzbekcha emas.
const UZ_MARKS = /[og][ʻ'‘’][a-z]|\b(?:sahifa|natija|natijalar|urinish|savol|javob|parol|bildirishnoma|testlar|ro'yxat|kirish|chiqish)\b/i;

const student = makeUser('student', { id: 3, username: 'stu', first_name: 'Ali', last_name: 'Karimov', grade_level: 7 });
const TEST = {
  id: 1,
  title: 'Algebra',
  test_code: 'BM-AAA111',
  subject_name: 'Math',
  created_by_name: 'Teacher One',
  difficulty: 'easy',
  duration_minutes: 90,
  max_attempts: 3,
  my_attempts_count: 1,
  show_results: 'correct_answers',
  questions_count: 4,
  description: 'Basic algebra',
  require_fullscreen: true,
  grade_levels: [5, 6, 7],
  language: 'en',
  language_level: 'B1',
  is_class_test: true,
};
const RESULT = {
  id: 1,
  test: 1,
  test_title: 'Algebra',
  test_code: 'BM-AAA111',
  attempt_number: 2,
  started_at: '2026-03-02T09:00:00Z',
  finished_at: '2026-03-02T09:20:00Z',
  duration_seconds: 1200,
  score: 7.5,
  max_score: 10,
  percentage: 75,
  total_questions: 10,
  correct_answers: 7,
  answers_locked: false,
  submit_reason: 'leave_limit',
  certificate_available: true,
};
const SESSION = buildSession({
  attempt: {
    id: 77,
    attempt_number: 1,
    started_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 1800_000).toISOString(),
    server_time: new Date().toISOString(),
    remaining_seconds: 1800,
    tab_switches: 0,
    resumed: false,
  },
  test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111', duration_minutes: 30 },
  questions: [
    { id: 1, question_type: 'single', text: 'First question', image: null, has_formula: false, points: 2, order: 1, choices: [{ id: 11, text: 'A', order: 0 }, { id: 12, text: 'B', order: 1 }] },
    { id: 2, question_type: 'multiple', text: 'Second question', image: null, has_formula: false, points: 1.5, order: 2, choices: [{ id: 21, text: 'C', order: 0 }, { id: 22, text: 'D', order: 1 }] },
  ],
  saved_answers: {},
});

const notificationsCtx = { count: 2, version: 0, enabled: true, refresh: vi.fn().mockResolvedValue(), adjust: vi.fn(), sync: vi.fn() };

// [nom, funksiya: render, kutilgan matn kaliti (har tilda tarjima qilingan), ixtiyoriy kutish]
const CASES = [
  ['Landing', () => renderPage(<Landing />, { user: null }), 'public.landing.featuresTitle'],
  ['About', () => renderPage(<About />, { user: null }), 'public.about.goalTitle'],
  ['Guide', () => renderPage(<Guide />, { user: null }), 'public.guide.studentTitle'],
  ['VerifyCertificate', () => renderPage(<VerifyCertificate />, { user: null }), 'public.verify.codeLabel'],
  ['Login', () => renderPage(<Login />, { user: null }), 'auth.login.title'],
  ['Register', () => renderPage(<Register />, { user: null }), 'auth.register.roleLegend'],
  [
    'ChangePassword',
    () => renderPage(<ChangePassword />, { user: makeUser('student', { id: 7, username: 'ali', first_name: 'Ali', must_change_password: true }) }),
    'auth.changePassword.title',
  ],
  ['NotFound', () => renderPage(<NotFound />, { user: null }), 'common.status.notFoundTitle'],
  ['StudentDashboard', () => renderPage(<StudentDashboard />, { user: student }), 'student.dashboard.recent'],
  ['StudentTests', () => renderPage(<StudentTests />, { user: student }), 'student.tests.listTitle'],
  [
    'StudentTestDetail',
    () =>
      renderPage(
        <Routes>
          <Route path="/student/tests/:id" element={<StudentTestDetail />} />
        </Routes>,
        { user: student, route: '/student/tests/1' },
      ),
    'student.detail.rules',
  ],
  ['StudentResults', () => renderPage(<StudentResults />, { user: student }), 'student.results.history'],
  [
    'StudentResult',
    () =>
      renderPage(
        <Routes>
          <Route path="/student/results/:attemptId" element={<StudentResult />} />
        </Routes>,
        { user: student, route: '/student/results/1' },
      ),
    'student.result.yourResult',
  ],
  [
    'StudentLeaderboard',
    () =>
      renderPage(
        <Routes>
          <Route path="/student/tests/:id/leaderboard" element={<StudentLeaderboard />} />
        </Routes>,
        { user: student, route: '/student/tests/1/leaderboard' },
      ),
    'student.leaderboard.tableTitle',
  ],
  ['ExamSession', () => renderPage(<ExamSession testId={5} session={SESSION} />, { user: student, route: '/student/take/5' }), 'exam.session.finish'],
  ['Profile', () => renderPage(<Profile />, { user: student }), 'profile.personal'],
  [
    'Notifications',
    () =>
      renderPage(
        <NotificationsContext.Provider value={notificationsCtx}>
          <Notifications />
        </NotificationsContext.Provider>,
        { user: student },
      ),
    'notifications.page.description',
  ],
  [
    'Navbar+Sidebar+Footer',
    () =>
      renderPage(
        <>
          <Navbar onMenuClick={() => {}} />
          <Sidebar open onClose={() => {}} />
          <Footer />
        </>,
        { user: student },
      ),
    'layout.nav.myResults',
  ],
];

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([TEST]));
  studentApi.getStudentTest.mockResolvedValue(TEST);
  studentApi.saveAnswer.mockResolvedValue({});
  resultsApi.getMyResults.mockResolvedValue(page([RESULT]));
  resultsApi.getAttemptResult.mockResolvedValue({
    ...RESULT,
    show_results: 'correct_answers',
    reveal_condition: null,
    questions: [{ question_id: 1, question_type: 'single', text: 'First question', points: 2, points_earned: 0, is_correct: false, selected_choices: [11], correct_choices: [{ id: 12, text: 'B' }], image: null }],
  });
  resultsApi.getLeaderboard.mockResolvedValue({
    count: 1,
    next: null,
    previous: null,
    test: { id: 1, title: 'Algebra', test_code: 'BM-AAA111' },
    results: [{ rank: 1, student: 'Ali K.', username: 'stu', percentage: 80, score: 8, duration_seconds: 300, attempt_number: 1, is_me: true }],
  });
  subjectsApi.listSubjects.mockResolvedValue(page([]));
  notifApi.listNotifications.mockResolvedValue({
    count: 1,
    next: null,
    previous: null,
    unread_count: 1,
    results: [{ id: 1, kind: 'answers_revealed', title: 'Algebra finished', body: 'Final results.', link: '/student/results/1', is_read: false, created_at: new Date(Date.now() - 120_000).toISOString() }],
  });
});

afterEach(async () => {
  await setLanguage('uz', { persist: false });
});

describe.each([
  ['ru', /[А-Яа-яЁё]/],
  ['en', /^[\s\S]*$/],
])('%s tilida sahifalar', (lang, script) => {
  it.each(CASES)('%s: matn tilga mos, uz matni qolmagan, axe 0', async (_name, render, key) => {
    await setLanguage(lang, { persist: false });
    const { container } = render();
    const { translate } = await import('./core');
    const expected = translate(key, { count: 0 });
    await waitFor(() => expect(container.ownerDocument.body.textContent).toContain(expected.replace(/\{\w+\}/g, '').slice(0, 12)), { timeout: 10000 });
    // Asinxron ma'lumot kelishini kutamiz (skeleton -> kontent)
    await new Promise((r) => setTimeout(r, 50));
    // "O'zbekcha" — til tanlagichdagi tilning O'Z nomi (ataylab o'zbekcha qoladi)
    const text = container.ownerDocument.body.textContent.replace(/O'zbekcha/g, '');
    expect(text).toMatch(script);
    expect(text.match(UZ_MARKS)?.[0] ?? null, `uz matni qolgan: ...${text.slice(Math.max(0, (text.search(UZ_MARKS) || 0) - 30), (text.search(UZ_MARKS) || 0) + 40)}...`).toBeNull();
    expect(document.documentElement.lang).toBe(lang);
    const v = await axeViolations(container.ownerDocument.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('umumiy komponentlar (ru/en)', () => {
  it.each(['ru', 'en'])('%s: Modal yopish tugmasi va Pagination aria-label tilga mos', async (lang) => {
    await setLanguage(lang, { persist: false });
    const { translate } = await import('./core');
    renderPage(
      <>
        <Modal open onClose={() => {}} title="Title">
          <p>Body</p>
        </Modal>
        <Pagination page={2} pageSize={10} count={55} onPageChange={() => {}} onPageSizeChange={() => {}} />
      </>,
      { user: student },
    );
    expect(screen.getByRole('button', { name: translate('common.close') })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: translate('common.pagination.label') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: translate('common.pagination.next') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: translate('common.pagination.page', { n: 3 }) })).toBeInTheDocument();
  });
});
