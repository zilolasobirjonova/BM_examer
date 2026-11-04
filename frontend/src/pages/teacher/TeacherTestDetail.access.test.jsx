import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import TeacherTestDetail from './TeacherTestDetail';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({
  getTest: vi.fn(),
  listTestQuestions: vi.fn(),
  getAnswerKeySummary: vi.fn(() => Promise.resolve({ needs_answers_count: 0, total: 0, pending_question_ids: [] })),
  createTest: vi.fn(),
  updateTest: vi.fn(),
  activateTest: vi.fn(),
  completeTest: vi.fn(),
  deleteTest: vi.fn(),
  assignTest: vi.fn(),
}));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn(), createSubject: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn(), createClass: vi.fn() }));
vi.mock('../../api/questions', () => ({
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  uploadQuestionImage: vi.fn(),
  deleteQuestionImage: vi.fn(),
  importQuestions: vi.fn(),
  IMPORT_TEMPLATE_URL: '/questions/import/template/',
  exportUrl: (id) => `/questions/export/${id}/`,
}));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));
vi.mock('../../api/results', () => ({ getTestResults: vi.fn(), resultsExportUrl: (id) => `/results/test/${id}/export/` }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = {
  id: 5,
  title: 'Algebra 9',
  description: '',
  subject: 1,
  subject_name: 'Matematika',
  test_code: 'BM-A1B2C3',
  duration_minutes: 45,
  difficulty: 'medium',
  status: 'draft',
  max_attempts: 1,
  show_results: 'score_only',
  shuffle_questions: false,
  shuffle_choices: false,
  questions_count: 4,
  access: 'code',
  assigned_classes: [],
  assigned_classes_info: [],
  updated_at: '2026-05-01T10:00:00Z',
  created_at: '2026-04-01T10:00:00Z',
};
const CLASSES = [
  { id: 1, name: '9-A', students_count: 3 },
  { id: 2, name: '9-B', students_count: 4 },
];
const forClasses = (extra = {}) => ({ ...TEST, access: 'classes', assigned_classes: [1, 2], assigned_classes_info: [{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }], ...extra });

const renderDetail = (route = '/teacher/tests/5?tab=settings') =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/tests/:id" element={<TeacherTestDetail />} />
      </Routes>
      <Toaster />
    </>,
    { route, user: teacher },
  );

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.getTest.mockResolvedValue(TEST);
  testsApi.listTestQuestions.mockResolvedValue(page([]));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }]));
  classesApi.listClasses.mockResolvedValue(page(CLASSES));
});

const chips = () => within(screen.getByRole('list', { name: 'Test haqida qisqacha' }));

describe('TeacherTestDetail: kirish belgisi va "Kim yecha oladi"', () => {
  it('sarlavhada "Kod bilan" yoki "Sinflar: 9-A, 9-B"', async () => {
    const { unmount } = renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Algebra 9' });
    expect(chips().getByText('Kod bilan')).toBeInTheDocument();
    unmount();
    testsApi.getTest.mockResolvedValue(forClasses());
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'Algebra 9' });
    expect(chips().getByText('Sinflar: 9-A, 9-B')).toBeInTheDocument();
    expect(screen.getByText(/Test faqat tanlangan sinflarga ochiq/)).toBeInTheDocument();
  });

  it('Sozlamalar tabida "Kim yecha oladi" kartasi (draft): saqlash -> assign + test qayta yuklanadi', async () => {
    const user = userEvent.setup();
    testsApi.assignTest.mockResolvedValue(forClasses({ assigned_classes: [1] }));
    renderDetail();
    const card = (await screen.findByRole('heading', { name: 'Kim yecha oladi' })).closest('section');
    await user.click(within(card).getByRole('radio', { name: /Faqat tanlangan sinflar/ }));
    await user.click(await within(card).findByRole('checkbox', { name: '9-A' }));
    const calls = testsApi.getTest.mock.calls.length;
    await user.click(within(card).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(testsApi.assignTest).toHaveBeenCalledWith(5, { access: 'classes', class_ids: [1] }));
    await waitFor(() => expect(testsApi.getTest.mock.calls.length).toBeGreaterThan(calls));
  });

  it('active testda ogohlantirish; completed testda faqat o‘qish', async () => {
    const { unmount } = renderDetail();
    await screen.findByRole('heading', { name: 'Kim yecha oladi' });
    unmount();
    testsApi.getTest.mockResolvedValue(forClasses({ status: 'active' }));
    const second = renderDetail();
    expect(await screen.findByText(/Yangi qo'shilgan sinf o'quvchilariga bildirishnoma boradi/)).toBeInTheDocument();
    second.unmount();
    testsApi.getTest.mockResolvedValue(forClasses({ status: 'completed' }));
    renderDetail();
    expect(await screen.findByText(/kirish sozlamalarini o'zgartirib bo'lmaydi/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Faqat tanlangan sinflar/ })).not.toBeInTheDocument();
  });

  it('aktivlashtirish: sinfli testda dialogda bildirishnoma haqida; 400 no_assigned_classes xabari + maslahat dialog ichida', async () => {
    const user = userEvent.setup();
    testsApi.getTest.mockResolvedValue(forClasses());
    testsApi.activateTest.mockRejectedValue(apiError(400, { detail: 'Sinf tanlanmagan.', code: 'no_assigned_classes' }));
    renderDetail('/teacher/tests/5');
    await user.click(await screen.findByRole('button', { name: 'Aktivlashtirish' }));
    const dialog = screen.getByRole('dialog', { name: 'Testni aktivlashtirish' });
    expect(dialog).toHaveTextContent(/9-A, 9-B o'quvchilariga bildirishnoma yuboriladi/);
    await user.click(within(dialog).getByRole('button', { name: 'Ha, aktivlashtirish' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Sinf tanlanmagan.');
    expect(alert).toHaveTextContent(/kamida bitta sinfni tanlang/);
  });

  it('axe (Sozlamalar tabi, sinflar bilan)', async () => {
    testsApi.getTest.mockResolvedValue(forClasses({ status: 'active' }));
    const { container } = renderDetail();
    await screen.findByRole('heading', { name: 'Kim yecha oladi' });
    await screen.findByRole('checkbox', { name: '9-A' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
