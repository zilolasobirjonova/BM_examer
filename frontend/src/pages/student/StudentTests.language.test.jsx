import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import StudentTests from './StudentTests';
import StudentTestDetail from './StudentTestDetail';
import * as studentApi from '../../api/studentTests';
import * as subjectsApi from '../../api/subjects';
import { page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

// Bosqich 13b: o'quvchi tomoni — til/daraja belgisi, olimpiada belgisi, til filtri, til darajasi filtri (banner olib tashlangan).
vi.mock('../../api/studentTests', () => ({ listStudentTests: vi.fn(), getStudentTest: vi.fn(), getTestByCode: vi.fn(), startTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));
vi.mock('../../api/classes', () => ({ listMyClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }), listClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }) }));

const base = { id: 3, first_name: 'Ali', last_name: 'Valiyev', grade_level: 6 };
const noLevels = makeUser('student', { ...base, english_level: '', russian_level: '' });
const withLevel = makeUser('student', { ...base, english_level: 'B1', russian_level: '' });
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
  language: '',
  language_level: '',
  ...extra,
});
function Loc() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}
const renderList = (user = withLevel, route = '/student/tests') =>
  renderPage(
    <>
      <Routes>
        <Route path="/student/tests" element={<StudentTests />} />
      </Routes>
      <Loc />
    </>,
    { user, route },
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  studentApi.listStudentTests.mockResolvedValue(
    page([T(1, { title: 'Olimpiada: Ingliz tili (B1)', language: 'en', language_level: 'B1', questions_count: 30 }), T(2), T(3, { language: 'ru' })]),
  );
  studentApi.getStudentTest.mockResolvedValue(T(1, { title: 'Olimpiada: Ingliz tili (B1)', language: 'en', language_level: 'B1' }));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
});

describe('StudentTests: til va olimpiada', () => {
  it('kartada "Ingliz tili · B1" va "Olimpiada" belgisi; oddiy testda yo‘q', async () => {
    renderList();
    const c1 = (await screen.findByRole('link', { name: 'Olimpiada: Ingliz tili (B1)' })).closest('article');
    expect(c1).toHaveTextContent('Ingliz tili · B1');
    expect(c1).toHaveTextContent('Olimpiada');
    expect(screen.getByRole('link', { name: 'Test 2' }).closest('article')).not.toHaveTextContent(/Olimpiada|Ingliz|Rus/);
    expect(screen.getByRole('link', { name: 'Test 3' }).closest('article')).toHaveTextContent('Rus tili');
  });

  it('til filtri: ?language= URL ga va so‘rovga; tozalansa yuborilmaydi', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), 'en');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('/student/tests?language=en'));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0]).toMatchObject({ language: 'en', page: 1 });
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), '');
    await waitFor(() => expect(studentApi.listStudentTests.mock.calls.at(-1)[0].language).toBeUndefined());
  });

  it('yaroqsiz ?language=de so‘rovga qo‘shilmaydi', async () => {
    renderList(withLevel, '/student/tests?language=de');
    await screen.findByRole('link', { name: 'Test 2' });
    expect(studentApi.listStudentTests.mock.calls[0][0].language).toBeUndefined();
  });

  it('"Faqat olimpiadalar": nomi bo‘yicha qidiruv (search=Olimpiada), URL ga ulangan', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    await user.selectOptions(screen.getByLabelText("Olimpiada bo'yicha"), 'only');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('olympiad=only'));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0].search).toBe('Olimpiada');
  });

  it('batafsil sahifada til/daraja va olimpiada belgisi', async () => {
    renderPage(
      <Routes>
        <Route path="/student/tests/:id" element={<StudentTestDetail />} />
      </Routes>,
      { user: withLevel, route: '/student/tests/1' },
    );
    expect(await screen.findByText('Ingliz tili · B1')).toBeInTheDocument();
    expect(screen.getByText('Olimpiada')).toBeInTheDocument();
  });
});

describe('StudentTests: til darajasi filtri va banner yo‘qligi', () => {
  it('til darajasi filtri: ?language_level= URL ga va so‘rovga; tozalansa yuborilmaydi', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('link', { name: 'Test 2' });
    // Qo'shimcha filtrlar yig'ilgan; til darajasi til tanlanmaguncha o'chiq (bog'liq filtr).
    await user.click(screen.getByRole('button', { name: /Qo'shimcha filtrlar/ }));
    expect(screen.getByLabelText("Til darajasi bo'yicha")).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Til bo'yicha"), 'en');
    expect(screen.getByLabelText("Til darajasi bo'yicha")).toBeEnabled();
    expect(within(screen.getByLabelText("Til darajasi bo'yicha")).getAllByRole('option')).toHaveLength(10);
    await user.selectOptions(screen.getByLabelText("Til darajasi bo'yicha"), 'B1+');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('language_level=B1%2B'));
    expect(studentApi.listStudentTests.mock.calls.at(-1)[0]).toMatchObject({ language_level: 'B1+', page: 1 });
    await user.selectOptions(screen.getByLabelText("Til darajasi bo'yicha"), '');
    await waitFor(() => expect(studentApi.listStudentTests.mock.calls.at(-1)[0].language_level).toBeUndefined());
  });

  it('yaroqsiz ?language_level=Z9 so‘rovga qo‘shilmaydi', async () => {
    renderList(noLevels, '/student/tests?language_level=Z9');
    await screen.findByRole('link', { name: 'Test 2' });
    expect(studentApi.listStudentTests.mock.calls[0][0].language_level).toBeUndefined();
  });

  it('darajasiz o‘quvchi ham testlarni ko‘radi; til darajasi banneri yo‘q (faqat sinf banneri bo‘lishi mumkin)', async () => {
    renderList(noLevels);
    expect(await screen.findByRole('link', { name: 'Olimpiada: Ingliz tili (B1)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Test 3' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Til darajasi' })).toBeNull();
    expect(screen.queryByLabelText('Ingliz tili darajasi')).toBeNull();
  });

  it('til darajasi o‘zgarishi so‘rovni qayta yubormaydi (ko‘rinish qoidasi unga bog‘liq emas)', async () => {
    renderList(noLevels);
    await screen.findByRole('link', { name: 'Test 2' });
    expect(studentApi.listStudentTests).toHaveBeenCalledTimes(1);
  });

  it('axe', async () => {
    const { container } = renderList(noLevels);
    await screen.findByRole('link', { name: 'Test 2' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
