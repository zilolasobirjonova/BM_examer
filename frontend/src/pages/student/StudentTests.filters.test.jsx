import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import StudentTests from './StudentTests';
import * as studentApi from '../../api/studentTests';
import * as subjectsApi from '../../api/subjects';
import { page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/studentTests', () => ({ listStudentTests: vi.fn(), getStudentTest: vi.fn(), getTestByCode: vi.fn(), startTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../../api/classes', () => ({ listMyClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }), listClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }) }));

const student = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev', grade_level: 6, english_level: '', russian_level: '' });
const T = (id) => ({
  id, title: `Test ${id}`, description: '', subject: 1, subject_name: 'Matematika', created_by_name: 'oqituvchi', test_code: `BM-00000${id}`,
  duration_minutes: 30, difficulty: 'medium', max_attempts: 0, show_results: 'score_only', questions_count: 10, my_attempts_count: 0, grade_levels: [], language: '', language_level: '',
});
function Loc() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}
const renderList = (route = '/student/tests') =>
  renderPage(
    <>
      <Routes>
        <Route path="/student/tests" element={<StudentTests />} />
      </Routes>
      <Loc />
    </>,
    { user: student, route },
  );
const toggle = () => screen.getByRole('button', { name: /Qo'shimcha filtrlar/ });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(page([T(1), T(2), T(3)]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
});

describe('StudentTests: filtr paneli', () => {
  it('asosiy filtrlar ko‘rinadi, natijalar soni chiqadi, qo‘shimcha blok yig‘ilgan', async () => {
    renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    expect(screen.getByLabelText("Fan bo'yicha")).toBeVisible();
    expect(screen.getByLabelText("Sinf darajasi bo'yicha")).toBeVisible();
    expect(screen.getByText('3 ta test')).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText("Qiyinlik bo'yicha")).not.toBeVisible();
    expect(screen.queryByRole('button', { name: 'Filtrlarni tozalash' })).toBeNull();
  });

  it('yig‘ilish/ochilish', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText("Qiyinlik bo'yicha")).toBeVisible();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('faol qo‘shimcha filtr: blok ochiq, badge soni, tozalash hammasini bekor qiladi', async () => {
    const user = userEvent.setup();
    renderList('/student/tests?difficulty=easy&access=classes&subject=1');
    await screen.findByRole('link', { name: 'Test 2' });
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(toggle()).toHaveTextContent('2');
    await user.click(screen.getByRole('button', { name: 'Filtrlarni tozalash' }));
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent(/^\/student\/tests$/));
    expect(screen.queryByRole('button', { name: 'Filtrlarni tozalash' })).toBeNull();
  });

  it('til tozalansa, til darajasi ham tozalanadi va o‘chadi', async () => {
    const user = userEvent.setup();
    renderList('/student/tests?language=en&language_level=B1');
    await screen.findByRole('link', { name: 'Test 2' });
    expect(screen.getByLabelText("Til darajasi bo'yicha")).toBeEnabled();
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), '');
    await waitFor(() => expect(screen.getByLabelText("Til darajasi bo'yicha")).toBeDisabled());
    expect(screen.getByTestId('loc')).not.toHaveTextContent('language_level');
  });

  it('axe (yig‘ilgan va ochiq)', async () => {
    const user = userEvent.setup();
    const { container } = renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(toggle());
    v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
