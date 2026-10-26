import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import StudentTests from './StudentTests';
import StudentDashboard from './StudentDashboard';
import StudentTestDetail from './StudentTestDetail';
import Profile from '../Profile';
import TestCard from './TestCard';
import CodeEntryForm from '../../components/exam/CodeEntryForm';
import * as studentApi from '../../api/studentTests';
import * as resultsApi from '../../api/results';
import * as subjectsApi from '../../api/subjects';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { classTestGone, classTestNotFound } from '../../utils/classes';

const CLASS_TEST_GONE = classTestGone();
const CLASS_TEST_NOT_FOUND = classTestNotFound();

vi.mock('../../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
}));
vi.mock('../../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));
vi.mock('../../api/auth', () => ({ changePassword: vi.fn(), requestTeacher: vi.fn(), updateProfile: vi.fn() }));

const student = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev' });
const T = (id, extra = {}) => ({
  id,
  title: `Test ${id}`,
  description: '',
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'oqituvchi',
  test_code: `BM-00000${id}`,
  duration_minutes: 30,
  difficulty: 'medium',
  max_attempts: 0,
  show_results: 'score_only',
  questions_count: 10,
  my_attempts_count: 0,
  access: 'code',
  is_class_test: false,
  ...extra,
});
const MY = [{ id: 1, name: '9-A', owner_name: 'Ustoz Birinchi', students_count: 12 }];

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([T(1, { is_class_test: true, access: 'classes' }), T(2)]));
  studentApi.getStudentTest.mockResolvedValue(T(1, { is_class_test: true, access: 'classes' }));
  resultsApi.getMyResults.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
  classesApi.listClasses.mockResolvedValue(page(MY));
});

describe('TestCard: "Sinf testi" belgisi', () => {
  it('is_class_test bo‘lsa belgi (matn bilan), bo‘lmasa yo‘q', () => {
    const { unmount } = renderPage(<TestCard test={T(1, { is_class_test: true })} />, { user: student });
    expect(screen.getByText('Sinf testi')).toBeInTheDocument();
    unmount();
    renderPage(<TestCard test={T(2)} />, { user: student });
    expect(screen.queryByText('Sinf testi')).not.toBeInTheDocument();
  });
});

describe('StudentTests: sinf testlari', () => {
  const renderList = (route = '/student/tests') =>
    renderPage(
      <Routes>
        <Route path="/student/tests" element={<StudentTests />} />
      </Routes>,
      { user: student, route },
    );
  const lastParams = () => studentApi.listStudentTests.mock.calls.at(-1)[0];

  it('kartada "Sinf testi", filtr "Faqat sinfim testlari" -> ?access=classes so‘rovi', async () => {
    const user = userEvent.setup();
    renderList();
    const card = (await screen.findByRole('link', { name: 'Test 1' })).closest('article');
    expect(within(card).getByText('Sinf testi')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Test 2' }).closest('article')).queryByText('Sinf testi')).not.toBeInTheDocument();
    expect(lastParams().access).toBe('');
    await user.selectOptions(screen.getByLabelText("Test turi bo'yicha"), 'Faqat sinfim testlari');
    await waitFor(() => expect(lastParams().access).toBe('classes'));
  });

  it('URL dan tiklanadi; noma‘lum qiymat standartga tushadi; filtrli bo‘sh holat', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([]));
    renderList('/student/tests?access=classes');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
    expect(screen.getByLabelText("Test turi bo'yicha")).toHaveValue('classes');
    expect(lastParams().access).toBe('classes');
  });

  it('noma‘lum access qiymati yuborilmaydi', async () => {
    renderList('/student/tests?access=hack');
    await screen.findByRole('link', { name: 'Test 1' });
    expect(lastParams().access).toBe('');
    expect(screen.getByLabelText("Test turi bo'yicha")).toHaveValue('');
  });
});

describe('Kod bilan kirish: sinf uchun emas', () => {
  it('404 -> bitta xabar (kod noto‘g‘ri yoki sinfingiz uchun emas — farqlanmaydi)', async () => {
    const user = userEvent.setup();
    studentApi.getTestByCode.mockRejectedValue(apiError(404, { detail: 'Test topilmadi.' }));
    renderPage(<CodeEntryForm />, { user: student });
    await user.type(screen.getByRole('textbox'), 'A1B2C3');
    await user.click(screen.getByRole('button', { name: /Testga kirish/ }));
    expect(await screen.findByText(CLASS_TEST_NOT_FOUND)).toBeInTheDocument();
    expect(CLASS_TEST_NOT_FOUND).toBe('Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas.');
  });
});

describe('StudentTestDetail: sinf testi', () => {
  const renderDetail = () =>
    renderPage(
      <Routes>
        <Route path="/student/tests/:id" element={<StudentTestDetail />} />
      </Routes>,
      { user: student, route: '/student/tests/1' },
    );

  it('"Sinf testi" belgisi tafsilotda', async () => {
    renderDetail();
    const about = (await screen.findByRole('heading', { name: 'Test haqida' })).closest('section');
    expect(within(about).getByText('Sinf testi')).toBeInTheDocument();
  });

  it('getStudentTest 404 (sinfda emas): tushuntiruvchi xabar, qayta urinish yo‘q', async () => {
    studentApi.getStudentTest.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderDetail();
    expect(await screen.findByText('Test topilmadi')).toBeInTheDocument();
    expect(screen.getByText(CLASS_TEST_GONE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).not.toBeInTheDocument();
  });

  it('start 404 (sinfdan chiqarilgan): bitta xabar, tugma qayta ishlaydi', async () => {
    const user = userEvent.setup();
    studentApi.startTest.mockRejectedValue(apiError(404, { detail: 'Topilmadi.' }));
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Testni boshlash' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(CLASS_TEST_NOT_FOUND);
    expect(screen.getByRole('button', { name: 'Testni boshlash' })).toBeEnabled();
  });
});

describe('Mening sinflarim: dashboard va profil', () => {
  it('dashboard: sinf kartasi (nom, o‘qituvchi, soni)', async () => {
    renderPage(<StudentDashboard />, { user: student });
    const section = (await screen.findByRole('heading', { name: /Mening sinflarim/ })).closest('section');
    expect(await within(section).findByText('9-A')).toBeInTheDocument();
    expect(within(section).getByText('Ustoz Birinchi')).toBeInTheDocument();
    expect(within(section).getByText("12 ta o'quvchi")).toBeInTheDocument();
  });

  it('dashboard: sinfsiz o‘quvchi — "Siz hali sinfga qo‘shilmagansiz"', async () => {
    classesApi.listClasses.mockResolvedValue(page([]));
    renderPage(<StudentDashboard />, { user: student });
    expect(await screen.findByText("Siz hali sinfga qo'shilmagansiz")).toBeInTheDocument();
  });

  it('profil: student uchun "Mening sinflarim" bor, teacher uchun yo‘q (so‘rov ketmaydi)', async () => {
    const { unmount } = renderPage(<Profile />, { user: student });
    expect(await screen.findByText('9-A')).toBeInTheDocument();
    unmount();
    classesApi.listClasses.mockClear();
    renderPage(<Profile />, { user: makeUser('teacher', { id: 9 }) });
    await screen.findByRole('heading', { level: 1, name: 'Profil' });
    expect(screen.queryByText(/Mening sinflarim/)).not.toBeInTheDocument();
    expect(classesApi.listClasses).not.toHaveBeenCalled();
  });

  it('axe: dashboard', async () => {
    const { container } = renderPage(<StudentDashboard />, { user: student });
    await screen.findByText('9-A');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
