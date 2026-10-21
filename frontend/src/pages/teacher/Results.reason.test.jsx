import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import ResultsTab from './ResultsTab';
import AttemptDetail from './AttemptDetail';
import StudentResults from '../student/StudentResults';
import StudentResult from '../student/StudentResult';
import * as resultsApi from '../../api/results';
import * as studentApi from '../../api/studentTests';
import { page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

// Bosqich 12b: yakunlanish sababi (submit_reason) Badge'i va o'quvchi darajasi — o'qituvchi va o'quvchi natijalarida.
vi.mock('../../api/results', () => ({
  getTestResults: vi.fn(),
  getAttemptResult: vi.fn(),
  getMyResults: vi.fn(),
  resultsExportUrl: (id) => `/results/test/${id}/export/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn().mockResolvedValue({ count: 0, results: [] }) }));
vi.mock('../../api/studentTests', () => ({ getStudentTest: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const student = makeUser('student', { id: 3, grade_level: 6 });
const TEST = { id: 5, title: 'Algebra', test_code: 'BM-AAA111', status: 'completed' };
const A = (id, rank, name, username, extra = {}) => ({
  id,
  rank,
  student: { id: id + 100, username, full_name: name, grade_level: null },
  attempt_number: 1,
  score: 5,
  max_score: 10,
  percentage: 50,
  correct_answers: 5,
  total_questions: 10,
  duration_seconds: 125,
  tab_switches: 0,
  submit_reason: '',
  finished_at: '2026-04-02T10:30:00Z',
  ...extra,
});
const ROWS = [
  A(1, 1, 'Dilnoza', 'dilnoza', { student: { id: 101, username: 'dilnoza', full_name: 'Dilnoza', grade_level: 9 }, submit_reason: 'manual' }),
  A(2, 2, 'Aziz', 'aziz', { submit_reason: 'leave_limit', tab_switches: 2 }),
  A(3, 3, 'Bobur', 'bobur', { submit_reason: 'timeout' }),
  A(4, 4, 'Vali', 'vali', { submit_reason: 'test_closed' }),
  A(5, 5, 'Eski', 'eski', { submit_reason: '' }),
];

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getTestResults.mockResolvedValue({
    count: ROWS.length,
    results: ROWS,
    summary: { attempts: 5, students: 5, avg_percentage: 50, max_percentage: 50, min_percentage: 50, max_score: 10 },
  });
  studentApi.getStudentTest.mockResolvedValue({ id: 5, max_attempts: 0 });
});

describe('ResultsTab: sabab ustuni va o‘quvchi darajasi', () => {
  it('har sabab o‘z matni bilan; "" -> tire; "Oynadan chiqdi (avto)" ogohlantiruvchi (ikonka)', async () => {
    renderPage(<ResultsTab test={TEST} />, { user: teacher });
    const table = await screen.findByRole('table', { name: 'Test natijalari reytingi' });
    expect(within(table).getByRole('columnheader', { name: 'Yakunlanishi' })).toBeInTheDocument();
    const row = (name) => within(table).getByRole('row', { name: new RegExp(name) });
    expect(within(row('@dilnoza')).getByText("Qo'lda")).toBeInTheDocument();
    const leave = within(row('@aziz')).getByText('Oynadan chiqdi (avto)');
    expect(leave.closest('.ui-badge').querySelector('svg')).not.toBeNull();
    expect(within(row('@bobur')).getByText('Vaqt tugadi')).toBeInTheDocument();
    expect(within(row('@vali')).getByText('Test yakunlandi')).toBeInTheDocument();
    expect(within(row('@eski')).queryByText(/Qo'lda|Vaqt tugadi|Oynadan|Test yakunlandi/)).toBeNull();
  });

  it('o‘quvchi darajasi ismning yonida (bo‘lsa); bo‘lmasa belgi yo‘q', async () => {
    renderPage(<ResultsTab test={TEST} />, { user: teacher });
    const table = await screen.findByRole('table', { name: 'Test natijalari reytingi' });
    expect(within(within(table).getByRole('row', { name: /@dilnoza/ })).getByText('9-sinf')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /@aziz/ })).queryByText(/-sinf/)).toBeNull();
  });

  it('axe', async () => {
    const { container } = renderPage(<ResultsTab test={TEST} />, { user: teacher });
    await screen.findByRole('table', { name: 'Test natijalari reytingi' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AttemptDetail (o‘qituvchi): sabab va daraja', () => {
  const ATTEMPT = {
    id: 9,
    test: 5,
    test_title: 'Algebra',
    test_code: 'BM-AAA111',
    attempt_number: 1,
    started_at: '2026-04-02T10:00:00Z',
    finished_at: '2026-04-02T10:20:00Z',
    duration_seconds: 1200,
    score: 4,
    max_score: 8,
    percentage: 50,
    total_questions: 0,
    correct_answers: 0,
    tab_switches: 2,
    submit_reason: 'leave_limit',
    student: { id: 3, username: 'aziz', full_name: 'Aziz Karimov', grade_level: 8 },
    questions: [],
  };
  const renderDetail = () => renderPage(<AttemptDetail />, { path: '/teacher/tests/:id/attempts/:attemptId', route: '/teacher/tests/5/attempts/9', user: teacher });

  it('"Yakunlanishi" faktida ogohlantiruvchi Badge; "Sinf darajasi" fakti va tavsifda', async () => {
    resultsApi.getAttemptResult.mockResolvedValue(ATTEMPT);
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Aziz Karimov — 1-urinish' });
    const fact = (name) => screen.getByText(name, { selector: 'dt' }).closest('div');
    expect(fact('Yakunlanishi')).toHaveTextContent('Oynadan chiqdi (avto)');
    expect(fact('Sinf darajasi')).toHaveTextContent('8-sinf');
    expect(screen.getByText(/@aziz • 8-sinf/)).toBeInTheDocument();
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('submit_reason "" va darajasiz: fakt qatorlari yo‘q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue({ ...ATTEMPT, submit_reason: '', student: { ...ATTEMPT.student, grade_level: null } });
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Aziz Karimov — 1-urinish' });
    expect(screen.queryByText('Yakunlanishi', { selector: 'dt' })).toBeNull();
    expect(screen.queryByText('Sinf darajasi', { selector: 'dt' })).toBeNull();
  });
});

describe('O‘quvchi natijalari: sabab', () => {
  const R = (id, extra = {}) => ({
    id,
    test: 5,
    test_title: 'Algebra',
    test_code: 'BM-AAA111',
    attempt_number: id,
    started_at: '2026-03-01T09:00:00Z',
    finished_at: '2026-03-01T09:20:00Z',
    duration_seconds: 1200,
    score: 6,
    max_score: 10,
    percentage: 60,
    total_questions: 10,
    correct_answers: 6,
    answers_locked: false,
    ...extra,
  });

  it('StudentResults: jadvalda sabab ustuni', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([R(1, { submit_reason: 'leave_limit' }), R(2, { submit_reason: 'timeout' }), R(3, { submit_reason: '' })]));
    renderPage(
      <Routes>
        <Route path="/student/results" element={<StudentResults />} />
      </Routes>,
      { user: student, route: '/student/results' },
    );
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Oynadan chiqdi (avto)')).toBeInTheDocument();
    expect(within(table).getByText('Vaqt tugadi')).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Yakunlanishi' })).toBeInTheDocument();
  });

  it('StudentResult (bitta urinish): "Yakunlanishi"; submit_reason "" bo‘lsa yo‘q', async () => {
    resultsApi.getAttemptResult.mockResolvedValue({ ...R(9), id: 9, submit_reason: 'leave_limit', questions: [], show_results: 'score_only' });
    resultsApi.getMyResults.mockResolvedValue(page([]));
    const { unmount } = renderPage(
      <Routes>
        <Route path="/student/results/:attemptId" element={<StudentResult />} />
      </Routes>,
      { user: student, route: '/student/results/9' },
    );
    const dt = await screen.findByText('Yakunlanishi', { selector: 'dt' });
    expect(dt.closest('div')).toHaveTextContent('Oynadan chiqdi (avto)');
    unmount();
    resultsApi.getAttemptResult.mockResolvedValue({ ...R(9), id: 9, submit_reason: '', questions: [], show_results: 'score_only' });
    renderPage(
      <Routes>
        <Route path="/student/results/:attemptId" element={<StudentResult />} />
      </Routes>,
      { user: student, route: '/student/results/9' },
    );
    await screen.findByText('Sarflangan vaqt');
    expect(screen.queryByText('Yakunlanishi', { selector: 'dt' })).toBeNull();
  });
});
