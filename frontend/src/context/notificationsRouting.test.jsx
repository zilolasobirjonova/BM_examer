import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import client from '../api/client';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import * as studentApi from '../api/studentTests';
import * as testsApi from '../api/tests';
import * as resultsApi from '../api/results';
import * as subjectsApi from '../api/subjects';
import * as banksApi from '../api/banks';
import { axeViolations, formatViolations } from '../test/axe';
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
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));
vi.mock('../api/banks', () => ({ listBanks: vi.fn() }));
vi.mock('../api/tests', () => ({ listTests: vi.fn() }));
vi.mock('../api/users', () => ({ listUsers: vi.fn(), getUserStats: vi.fn() }));

const SLOW = { timeout: 15000 };
let original;
let seen;
let unread;
let items;

const signIn = (role, extra) => {
  tokenStorage.setTokens({ access: 'a', refresh: 'r' });
  authApi.getProfile.mockResolvedValue(makeUser(role, extra));
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  tokenStorage.clear();
  seen = [];
  unread = 0;
  items = [];
  original = client.defaults.adapter;
  client.defaults.adapter = async (config) => {
    if (!/\/notifications\//.test(config.url)) throw new Error(`kutilmagan so'rov: ${config.url}`);
    seen.push(`${config.method} ${config.url}`);
    const data = /unread-count/.test(config.url) ? { count: unread } : { count: items.length, next: null, previous: null, results: items };
    return { data, status: 200, statusText: 'OK', headers: {}, config, request: {} };
  };
  studentApi.listStudentTests.mockResolvedValue(page([]));
  studentApi.getStudentTest.mockResolvedValue({ id: 1, title: 'Algebra', questions_count: 4, duration_minutes: 10, max_attempts: 0, my_attempts_count: 0, show_results: 'score_only' });
  resultsApi.getMyResults.mockResolvedValue(page([]));
  resultsApi.getResultsStats.mockResolvedValue({ tests: { total: 0, draft: 0, active: 0, completed: 0 }, attempts: 0, students: 0, avg_percentage: 0, score_distribution: {}, per_test: [] });
  subjectsApi.listSubjects.mockResolvedValue(page([]));
  banksApi.listBanks.mockResolvedValue(page([]));
  testsApi.listTests.mockResolvedValue(page([]));
});
afterEach(() => {
  client.defaults.adapter = original;
});

const polls = () => seen.filter((s) => s.includes('unread-count')).length;

describe('/notifications marshruti: ProtectedRoute (hamma rol)', () => {
  it.each(['admin', 'teacher', 'student'])('%s: sahifa ochiladi, Sidebar’da faol "Bildirishnomalar" havolasi, Navbar’da qo‘ng‘iroqcha', async (role) => {
    signIn(role);
    renderApp('/notifications');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bildirishnomalar' }, SLOW)).toBeInTheDocument();
    const side = screen.getByLabelText('Asosiy menyu');
    const link = within(side).getByRole('link', { name: 'Bildirishnomalar' });
    expect(link).toHaveAttribute('href', '/notifications');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /^Bildirishnomalar, \d+ ta o'qilmagan$/ })).toBeInTheDocument();
  });

  it('kirmagan foydalanuvchi /login ga yo‘naltiriladi va polling ishlamaydi', async () => {
    renderApp('/notifications');
    expect(await screen.findByRole('heading', { name: 'Tizimga kirish' }, SLOW)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 100));
    expect(seen).toEqual([]);
  });
});

describe('qo‘ng‘iroqcha nishoni App ichida', () => {
  it('server sanog‘i nishonda va aria-label da', async () => {
    unread = 5;
    signIn('student');
    renderApp('/student');
    const bell = await screen.findByRole('button', { name: "Bildirishnomalar, 5 ta o'qilmagan" }, SLOW);
    expect(bell).toBeInTheDocument();
    expect(polls()).toBe(1);
  });

  it('imtihon sahifasida (/student/take/:id) Navbar ham, polling ham, toast ham yo‘q', async () => {
    unread = 3;
    signIn('student');
    studentApi.startTest.mockRejectedValue({ isAxiosError: true, response: { status: 404, data: {} } });
    sessionStorage.setItem('bm:attempt:active:1', JSON.stringify({ attemptId: 9, expiresAtClientMs: Date.now() + 100000 }));
    renderApp('/student/take/1');
    await screen.findByText('Test topilmadi', {}, SLOW);
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('button', { name: /Bildirishnomalar/ })).toBeNull();
    expect(polls()).toBe(0);
  });
});

describe('rol yangilanishi: o‘qituvchilik so‘rovi tasdiqlanganda (haqiqiy App oqimi)', () => {
  it('sanoq oshadi -> toast, profil qayta yuklanadi, rol teacher bo‘ladi, eski student sahifasidan teacher bosh sahifasiga o‘tiladi (403 yo‘q), Sidebar teacher', async () => {
    signIn('student', { id: 3 });
    renderApp('/student/tests');
    await screen.findByRole('heading', { level: 1, name: 'Testlar' }, SLOW);
    const side = () => screen.getByLabelText('Asosiy menyu');
    expect(within(side()).getByRole('link', { name: 'Natijalarim' })).toBeInTheDocument();
    expect(polls()).toBe(1);

    // admin tasdiqladi: yangi bildirishnoma + profil endi teacher
    unread = 1;
    items = [{ id: 40, kind: 'teacher_request_approved', title: "O'qituvchilik so'rovi tasdiqlandi", body: 'Endi test yarata olasiz.', link: '/teacher', is_read: false, created_at: new Date().toISOString() }];
    authApi.getProfile.mockResolvedValue(makeUser('teacher', { id: 3 }));
    await new Promise((r) => setTimeout(r, 1100)); // hodisa-polling uchun minimal oraliq
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(await screen.findByText('Yangi bildirishnoma', {}, SLOW)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: "O'qituvchi paneli" }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /ruxsat yo'q/i })).toBeNull();
    await waitFor(() => expect(within(side()).getByRole('link', { name: 'Testlarim' })).toBeInTheDocument());
    expect(within(side()).queryByRole('link', { name: 'Natijalarim' })).toBeNull();
    expect(screen.getByText(/Rolingiz yangilandi/)).toBeInTheDocument();

    // panel: bosish -> o'qilgan + /teacher
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: "Bildirishnomalar, 1 ta o'qilmagan" }));
    expect(await screen.findByText("O'qituvchilik so'rovi tasdiqlandi")).toBeInTheDocument();
  });
});

describe('a11y (axe, jsdom): to‘liq ilova tartibi', () => {
  it('/notifications sahifasi AppLayout ichida', async () => {
    items = [{ id: 1, kind: 'answers_revealed', title: 'Test yakunlandi', body: 'Natijalar yakuniy.', link: '/student/results/1', is_read: false, created_at: new Date().toISOString() }];
    unread = 1;
    signIn('student');
    renderApp('/notifications');
    await screen.findByText('Test yakunlandi', {}, SLOW);
    const v = await axeViolations(document.body, { region: true });
    expect(v, formatViolations(v)).toEqual([]);
  });
});
