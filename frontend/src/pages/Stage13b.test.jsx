import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import TeacherTests from './teacher/TeacherTests';
import TotalPoints from './teacher/TotalPoints';
import AdminUsers from './admin/AdminUsers';
import UserCreateModal from '../components/users/UserCreateModal';
import StudentResults from './student/StudentResults';
import QuestionCard from './teacher/QuestionCard';
import * as testsApi from '../api/tests';
import * as subjectsApi from '../api/subjects';
import * as usersApi from '../api/users';
import * as resultsApi from '../api/results';
import * as authApi from '../api/auth';
import * as classesApi from '../api/classes';
import tokenStorage from '../api/tokenStorage';
import { page, renderPage } from '../test/renderPage';
import { renderApp, makeUser } from '../test/renderApp';
import { axeViolations, formatViolations } from '../test/axe';

// Bosqich 13b: kasr ball ko'rinishi, jami ball, til filtri/belgilari (o'qituvchi), admin til darajalari, Register.
vi.mock('../api/tests', () => ({ listTests: vi.fn(), listTestQuestions: vi.fn(), deleteTest: vi.fn(), duplicateTest: vi.fn() }));
vi.mock('../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../api/results', () => ({ getMyResults: vi.fn() }));
vi.mock('../api/classes', () => ({ listClasses: vi.fn() }));
vi.mock('../api/users', async (importOriginal) => ({
  ...(await importOriginal()),
  listUsers: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getUserStats: vi.fn(),
  approveTeacher: vi.fn(),
  rejectTeacher: vi.fn(),
  createUser: vi.fn(),
}));
vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const T = (id, title, extra = {}) => ({
  id,
  title,
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'tch',
  test_code: `BM-00000${id}`,
  duration_minutes: 60,
  difficulty: 'hard',
  status: 'draft',
  max_attempts: 1,
  show_results: 'score_only',
  questions_count: 30,
  created_at: '2026-04-01T10:00:00Z',
  language: '',
  language_level: '',
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
  classesApi.listClasses.mockResolvedValue(page([]));
});

describe('Jami ball (TotalPoints)', () => {
  it('10x0.9 + 10x1.5 + 10x2.6 = 50 aniq (butun savollar ro‘yxatidan, float xatosiz)', async () => {
    const qs = [...Array(10).fill(0.9), ...Array(10).fill(1.5), ...Array(10).fill(2.6)].map((points, i) => ({ id: i + 1, points }));
    testsApi.listTestQuestions.mockResolvedValue(page(qs));
    renderPage(<TotalPoints testId={5} />, { user: teacher });
    expect(await screen.findByTestId('total-points')).toHaveTextContent('Jami ball: 50');
  });

  it('kasr yig‘indi: 3 ta 0.9 + 2.6 = 5.3', async () => {
    testsApi.listTestQuestions.mockResolvedValue(page([0.9, 0.9, 0.9, 2.6].map((points, i) => ({ id: i, points }))));
    renderPage(<TotalPoints testId={5} />, { user: teacher });
    expect(await screen.findByTestId('total-points')).toHaveTextContent('Jami ball: 5.3');
  });

  it('xatoda hech narsa ko‘rsatilmaydi (jim)', async () => {
    testsApi.listTestQuestions.mockRejectedValue({ isAxiosError: true, response: { status: 500, data: {}, headers: {} } });
    renderPage(<TotalPoints testId={5} />, { user: teacher });
    await waitFor(() => expect(testsApi.listTestQuestions).toHaveBeenCalled());
    expect(screen.queryByTestId('total-points')).toBeNull();
  });
});

describe('QuestionCard: kasr ball', () => {
  it('"0.9 ball", "2.6 ball", float shovqini yo‘q', () => {
    const q = { id: 1, question_type: 'single', difficulty: 'easy', text: 'S', points: 0.1 + 0.2, choices: [] };
    const { rerender } = renderPage(<QuestionCard question={{ ...q, points: 0.9 }} number={1} />, { user: teacher });
    expect(screen.getByText('0.9 ball')).toBeInTheDocument();
    rerender(<QuestionCard question={q} number={1} />);
    expect(screen.queryByText(/0\.30000/)).toBeNull();
  });
});

describe('StudentResults: kasr ball', () => {
  it('"37.6 / 50 ball" ko‘rinadi, 5.300000000000001 -> 5.3', async () => {
    const R = (id, score, max_score) => ({
      id,
      test: 1,
      test_title: 'Olimpiada: Matematika (5-sinf)',
      test_code: 'BM-AAA111',
      subject_name: 'Matematika',
      attempt_number: id,
      started_at: '2026-03-01T09:00:00Z',
      finished_at: '2026-03-01T09:20:00Z',
      duration_seconds: 1200,
      score,
      max_score,
      percentage: 75.2,
      total_questions: 30,
      correct_answers: 20,
      answers_locked: false,
    });
    resultsApi.getMyResults.mockResolvedValue(page([R(1, 37.6, 50), R(2, 5.300000000000001, 50.0)]));
    renderPage(
      <Routes>
        <Route path="/student/results" element={<StudentResults />} />
      </Routes>,
      { user: makeUser('student', { id: 3 }), route: '/student/results' },
    );
    const table = await screen.findByRole('table');
    expect(within(table).getByText('37.6 / 50')).toBeInTheDocument();
    expect(within(table).getByText('5.3 / 50')).toBeInTheDocument();
    expect(screen.queryByText(/5\.3000/)).toBeNull();
  });
});

describe('TeacherTests: til filtri va belgisi', () => {
  const ROWS = [T(1, 'Olimpiada: Ingliz tili (B1)', { language: 'en', language_level: 'B1' }), T(2, 'Algebra')];
  const renderList = (route = '/teacher/tests') =>
    renderPage(
      <Routes>
        <Route path="/teacher/tests" element={<TeacherTests />} />
      </Routes>,
      { route, user: teacher },
    );

  it('belgi: "Ingliz tili · B1" va "Olimpiada"; oddiy testda yo‘q', async () => {
    testsApi.listTests.mockResolvedValue(page(ROWS));
    renderList();
    const row = (await screen.findByRole('link', { name: 'Olimpiada: Ingliz tili (B1)' })).closest('tr');
    expect(within(row).getByText(/Ingliz tili · B1/)).toBeInTheDocument();
    expect(within(row).getByText('Olimpiada')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Algebra' }).closest('tr')).queryByText(/Ingliz|Olimpiada/)).toBeNull();
  });

  it('filtr: ?language=ru so‘rovga uzatiladi; yaroqsiz qiymat yuborilmaydi', async () => {
    testsApi.listTests.mockResolvedValue(page(ROWS));
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Algebra' });
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), 'ru');
    await waitFor(() => expect(testsApi.listTests.mock.calls.at(-1)[0].language).toBe('ru'));
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), '');
    await waitFor(() => expect(testsApi.listTests.mock.calls.at(-1)[0].language).toBeUndefined());
  });

  it('yaroqsiz ?language=xx yuborilmaydi (400 invalid_language bo‘lmasin)', async () => {
    testsApi.listTests.mockResolvedValue(page(ROWS));
    renderList('/teacher/tests?language=xx');
    await screen.findByRole('link', { name: 'Algebra' });
    expect(testsApi.listTests.mock.calls[0][0].language).toBeUndefined();
  });

  it('axe', async () => {
    testsApi.listTests.mockResolvedValue(page(ROWS));
    const { container } = renderList();
    await screen.findByRole('link', { name: 'Algebra' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AdminUsers: til darajalari', () => {
  const U = (id, username, role, extra = {}) => ({
    id,
    username,
    email: '',
    first_name: username.toUpperCase(),
    last_name: 'Test',
    role,
    phone: '',
    avatar: null,
    is_active: true,
    created_at: '2026-03-01T10:00:00Z',
    last_login: null,
    grade_level: null,
    english_level: '',
    russian_level: '',
    ...extra,
  });
  const ROWS = [U(2, 'ali', 'student', { english_level: 'B1', russian_level: 'A2+' }), U(4, 'bob', 'teacher')];

  beforeEach(() => {
    usersApi.listUsers.mockImplementation(() => Promise.resolve(page(ROWS)));
  });

  it('ustun "Ingliz: B1, Rus: A2+"', async () => {
    renderPage(<AdminUsers />);
    const table = await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    expect(within(within(table).getByRole('row', { name: /@ali/ })).getByText('Ingliz: B1, Rus: A2+')).toBeInTheDocument();
  });

  it('tahrirlash: selectlar joriy qiymat bilan, PUT english_level/russian_level; tozalash ""', async () => {
    const user = userEvent.setup();
    usersApi.updateUser.mockResolvedValue(ROWS[0]);
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @ali' }));
    const dialog = screen.getByRole('dialog', { name: 'Tahrirlash: @ali' });
    expect(within(dialog).getByLabelText('Ingliz tili darajasi')).toHaveValue('B1');
    await user.selectOptions(within(dialog).getByLabelText('Ingliz tili darajasi'), 'C1');
    await user.selectOptions(within(dialog).getByLabelText('Rus tili darajasi'), '');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalledTimes(1));
    expect(usersApi.updateUser.mock.calls[0][1]).toMatchObject({ english_level: 'C1', russian_level: '' });
  });

  it('o‘qituvchi tahrirlashda til darajasi maydoni yo‘q va yuborilmaydi', async () => {
    const user = userEvent.setup();
    usersApi.updateUser.mockResolvedValue(ROWS[1]);
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @bob' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Ingliz tili darajasi')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalled());
    expect(usersApi.updateUser.mock.calls[0][1]).not.toHaveProperty('english_level');
  });

  it('UserCreateModal: faqat student roli; tanlansa payloadda, tanlanmasa yo‘q', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockResolvedValue({ id: 9, username: 'yangi', temporary_password: 'Abc123Def4' });
    renderPage(<UserCreateModal onClose={vi.fn()} onCreated={vi.fn()} />);
    expect(screen.getByLabelText('Ingliz tili darajasi')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Login/), 'yangi');
    await user.selectOptions(screen.getByLabelText('Rus tili darajasi'), 'B2+');
    await user.click(screen.getByRole('button', { name: /Yaratish/ }));
    await waitFor(() => expect(usersApi.createUser).toHaveBeenCalled());
    const payload = usersApi.createUser.mock.calls[0][0];
    expect(payload.russian_level).toBe('B2+');
    expect(payload).not.toHaveProperty('english_level');
  });
});

describe('Register: til darajasi', () => {
  async function fillBasics() {
    fireEvent.change(await screen.findByLabelText(/^login/i), { target: { value: 'ali' } });
    fireEvent.change(screen.getByLabelText(/^parol \*/i), { target: { value: 'abc12345!' } });
    fireEvent.change(screen.getByLabelText(/parolni takrorlang/i), { target: { value: 'abc12345!' } });
  }
  beforeEach(() => {
    authApi.login.mockRejectedValue({ isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' });
  });

  it('o‘quvchi uchun ixtiyoriy; tanlanmasa payloadda yo‘q, tanlansa yuboriladi', async () => {
    authApi.register.mockResolvedValue({});
    renderApp('/register');
    await fillBasics();
    expect(screen.getByLabelText('Ingliz tili darajasi')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(authApi.register.mock.calls[0][0]).not.toHaveProperty('english_level');
    expect(authApi.register.mock.calls[0][0]).not.toHaveProperty('russian_level');
  });

  it('tanlangan daraja payloadda', async () => {
    authApi.register.mockResolvedValue({});
    renderApp('/register');
    await fillBasics();
    await userEvent.selectOptions(screen.getByLabelText('Ingliz tili darajasi'), 'B1+');
    await userEvent.click(screen.getByRole('button', { name: /ro'yxatdan o'tish/i }));
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(authApi.register.mock.calls[0][0]).toMatchObject({ english_level: 'B1+' });
  });
});
