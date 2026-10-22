import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import StudentTests from './StudentTests';
import StudentDashboard from './StudentDashboard';
import StudentTestDetail from './StudentTestDetail';
import CodeEntryForm from '../../components/exam/CodeEntryForm';
import * as studentApi from '../../api/studentTests';
import * as resultsApi from '../../api/results';
import * as subjectsApi from '../../api/subjects';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

// Bosqich 12b: o'quvchi tomoni — daraja banneri, ?grade= filtri, daraja belgisi, by-code 404 matni.
vi.mock('../../api/studentTests', () => ({
  listStudentTests: vi.fn(),
  getStudentTest: vi.fn(),
  getTestByCode: vi.fn(),
  startTest: vi.fn(),
}));
vi.mock('../../api/results', () => ({ getMyResults: vi.fn(), getAttemptResult: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../../api/classes', () => ({ listMyClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }), listClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }) }));

const noGrade = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev', grade_level: null });
const grade6 = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev', grade_level: 6 });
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
  grade_levels: [],
  ...extra,
});

function Loc() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([T(1, { grade_levels: [5, 6, 7] }), T(2, { grade_levels: [5, 7] }), T(3)]));
  studentApi.getStudentTest.mockResolvedValue(T(1, { grade_levels: [5, 6] }));
  resultsApi.getMyResults.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
});

const renderList = (user = grade6, route = '/student/tests') =>
  renderPage(
    <>
      <Routes>
        <Route path="/student/tests" element={<StudentTests />} />
      </Routes>
      <Loc />
    </>,
    { user, route },
  );

describe('StudentTests: daraja belgisi va filtri', () => {
  it('TestCard: oraliq / vergul bilan / darajasiz -> belgi yo‘q', async () => {
    renderList();
    const c1 = (await screen.findByRole('link', { name: 'Test 1' })).closest('article');
    expect(c1).toHaveTextContent('5–7-sinflar');
    expect(screen.getByRole('link', { name: 'Test 2' }).closest('article')).toHaveTextContent('5, 7-sinflar');
    expect(screen.getByRole('link', { name: 'Test 3' }).closest('article')).not.toHaveTextContent('sinf');
  });

  it('filtr: ?grade= URL ga yoziladi va so‘rovga uzatiladi; sahifa 1 ga qaytadi; "Barcha darajalar" tozalaydi', async () => {
    const user = userEvent.setup();
    renderList(grade6, '/student/tests?page=2');
    await screen.findByRole('link', { name: 'Test 1' });
    await user.selectOptions(screen.getByLabelText("Sinf darajasi bo'yicha"), '5');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('/student/tests?grade=5'));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0]).toMatchObject({ grade: 5, page: 1 });
    await user.selectOptions(screen.getByLabelText("Sinf darajasi bo'yicha"), '');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent(/^\/student\/tests$/));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0].grade).toBeUndefined();
  });

  it('URL dan tiklanadi; yaroqsiz ?grade=99 so‘rovga qo‘shilmaydi (400 invalid_grade bo‘lmasin)', async () => {
    renderList(grade6, '/student/tests?grade=8');
    await screen.findByRole('link', { name: 'Test 1' });
    expect(screen.getByLabelText("Sinf darajasi bo'yicha")).toHaveValue('8');
    expect(studentApi.listStudentTests.mock.calls[0][0].grade).toBe(8);
    renderList(grade6, '/student/tests?grade=99');
    await waitFor(() => expect(studentApi.listStudentTests.mock.calls.length).toBeGreaterThan(1));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0].grade).toBeUndefined();
  });

  it('filtr bilan bo‘sh natija: "Hech narsa topilmadi"', async () => {
    studentApi.listStudentTests.mockResolvedValue(page([]));
    renderList(grade6, '/student/tests?grade=3');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });
});

describe('Daraja banneri (darajasi yo‘q o‘quvchi)', () => {
  it('StudentTests: banner + Profilga havola; yopilsa localStorage da eslab qolinadi', async () => {
    const user = userEvent.setup();
    const { unmount } = renderList(noGrade);
    expect(await screen.findByText(/Sinf darajangizni tanlang/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Profilga o'tish" })).toHaveAttribute('href', '/profile');
    await user.click(screen.getByRole('button', { name: 'Eslatmani yopish' }));
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
    expect(localStorage.getItem('bm:grade-notice-dismissed:3')).toBe('1');
    unmount();
    renderList(noGrade);
    await screen.findByRole('link', { name: 'Test 1' });
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
  });

  it('daraja tanlangan o‘quvchiga banner ko‘rinmaydi', async () => {
    renderList(grade6);
    await screen.findByRole('link', { name: 'Test 1' });
    expect(screen.queryByText(/Sinf darajangizni tanlang/)).toBeNull();
  });

  it('Dashboard: banner ko‘rinadi', async () => {
    renderPage(<StudentDashboard />, { user: noGrade, route: '/student' });
    expect(await screen.findByText(/Sinf darajangizni tanlang/)).toBeInTheDocument();
  });

  it('banner bilan sahifa axe: 0 violation', async () => {
    const { container } = renderList(noGrade);
    await screen.findByText(/Sinf darajangizni tanlang/);
    await screen.findByRole('link', { name: 'Test 1' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentTestDetail: daraja belgisi', () => {
  it('tafsilotda belgi', async () => {
    renderPage(
      <Routes>
        <Route path="/student/tests/:id" element={<StudentTestDetail />} />
      </Routes>,
      { user: grade6, route: '/student/tests/1' },
    );
    const about = (await screen.findByRole('heading', { name: 'Test haqida' })).closest('section');
    expect(within(about).getByText('5–6-sinflar')).toBeInTheDocument();
  });
});

describe('Kod bilan kirish: by-code 404 (yangi backend matni)', () => {
  const NEW_TEXT = 'Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz/til darajangiz uchun emas.';
  const enter = async () => {
    const user = userEvent.setup();
    renderPage(<CodeEntryForm />, { user: grade6 });
    await user.type(screen.getByRole('textbox'), 'A1B2C3');
    await user.click(screen.getByRole('button', { name: /Testga kirish/ }));
  };

  it('backend detail (not_found) ko‘rsatiladi', async () => {
    studentApi.getTestByCode.mockRejectedValue(apiError(404, { detail: NEW_TEXT, code: 'not_found' }));
    await enter();
    expect(await screen.findByText(NEW_TEXT)).toBeInTheDocument();
  });

  it('detail kodsiz/eski server: zaxira matn bir xil yangi matn', async () => {
    studentApi.getTestByCode.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    await enter();
    expect(await screen.findByText(NEW_TEXT)).toBeInTheDocument();
  });
});
