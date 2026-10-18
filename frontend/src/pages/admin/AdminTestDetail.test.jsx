import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminTestDetail from './AdminTestDetail';
import * as testsApi from '../../api/tests';
import * as resultsApi from '../../api/results';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/tests', () => ({ getTest: vi.fn(), listTestQuestions: vi.fn(), listTests: vi.fn() }));
vi.mock('../../api/results', () => ({ getTestResults: vi.fn(), getResultsStats: vi.fn() }));

const TEST = {
  id: 5,
  title: 'Algebra 1',
  description: 'Chiziqli tenglamalar',
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'teach',
  test_code: 'BM-ABC123',
  duration_minutes: 45,
  difficulty: 'hard',
  status: 'active',
  shuffle_questions: true,
  shuffle_choices: false,
  max_attempts: 0,
  show_results: 'detailed',
  questions_count: 2,
  created_at: '2026-04-01T10:00:00Z',
};
const QUESTIONS = [
  {
    id: 11,
    question_type: 'single',
    text: 'Hisoblang: $x^2 = 4$',
    difficulty: 'easy',
    points: 2,
    image: null,
    choices: [
      { id: 1, text: '$x=2$', is_correct: true, order: 0 },
      { id: 2, text: 'x=3', is_correct: false, order: 1 },
    ],
  },
  {
    id: 12,
    question_type: 'multiple',
    text: 'Tub sonlar',
    difficulty: 'medium',
    points: 1,
    image: 'http://x/img.png',
    choices: [
      { id: 3, text: '2', is_correct: true, order: 0 },
      { id: 4, text: '4', is_correct: false, order: 1 },
    ],
  },
];
const RESULT = (id, rank, name, pct) => ({
  id,
  rank,
  student: { id, username: name.toLowerCase(), full_name: name },
  attempt_number: 1,
  started_at: '2026-05-01T10:00:00Z',
  finished_at: '2026-05-01T10:20:00Z',
  duration_seconds: 1200,
  score: 8,
  max_score: 10,
  percentage: pct,
  correct_answers: 8,
  total_questions: 10,
  tab_switches: 2,
});
const RESULTS = page([RESULT(1, 1, 'Ali', 80), RESULT(2, 2, 'Vali', 50)], {
  test: { id: 5, title: 'Algebra 1', test_code: 'BM-ABC123' },
  summary: { attempts: 2, students: 2, avg_percentage: 65, max_percentage: 80, min_percentage: 50, max_score: 10 },
});

const renderDetail = () => renderPage(<AdminTestDetail />, { route: '/admin/tests/5', path: '/admin/tests/:id' });

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.getTest.mockResolvedValue(TEST);
  testsApi.listTestQuestions.mockResolvedValue(page(QUESTIONS));
  resultsApi.getTestResults.mockResolvedValue(RESULTS);
});

describe('AdminTestDetail', () => {
  it('yuklanish holati, so‘ng sarlavha va sozlamalar', async () => {
    const d = deferred();
    testsApi.getTest.mockReturnValueOnce(d.promise);
    renderDetail();
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('yuklanmoqda');
    d.resolve(TEST);
    expect(await screen.findByRole('heading', { level: 1, name: 'Algebra 1' })).toBeInTheDocument();
    const settings = screen.getByRole('region', { name: 'Test sozlamalari' });
    expect(within(settings).getByText('BM-ABC123')).toBeInTheDocument();
    expect(within(settings).getByText('Cheksiz')).toBeInTheDocument();
    expect(within(settings).getByText('45 daqiqa')).toBeInTheDocument();
    expect(within(settings).getByText('Batafsil')).toBeInTheDocument();
    expect(within(settings).getByText('Chiziqli tenglamalar')).toBeInTheDocument();
    expect(testsApi.getTest.mock.calls[0][0]).toBe('5');
    expect(screen.getByRole('link', { name: /testlar ro'yxatiga qaytish/i })).toHaveAttribute('href', '/admin/tests');
  });

  it('savollar: MathRenderer (KaTeX), to‘g‘ri variantlar matn bilan belgilangan, rasm', async () => {
    const { container } = renderDetail();
    await screen.findByText('Tub sonlar');
    expect(container.querySelector('.katex')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').filter((li) => li.classList.contains('choice'));
    const correct = items.filter((li) => li.classList.contains('is-correct'));
    expect(correct).toHaveLength(2);
    correct.forEach((li) => expect(li).toHaveTextContent("To'g'ri javob"));
    expect(screen.getByAltText('Savolga ilova qilingan rasm')).toHaveAttribute('src', 'http://x/img.png');
    expect(testsApi.listTestQuestions.mock.calls[0][1]).toEqual({ page: 1, page_size: 10 });
  });

  it('natijalar: summary, reyting jadvali, tartiblash va qidiruv parametrlari', async () => {
    renderDetail();
    await screen.findByText('Vali');
    const table = screen.getByRole('table', { name: 'Test natijalari va reyting' });
    expect(within(table).getByRole('row', { name: /Ali/ })).toHaveTextContent('80%');
    expect(within(table).getAllByText('20 daq 0 s')).toHaveLength(2);
    expect(screen.getByText("O'rtacha natija")).toBeInTheDocument();
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(resultsApi.getTestResults.mock.calls[0][0]).toBe('5');
    expect(resultsApi.getTestResults.mock.calls[0][1]).toEqual({ page: 1, page_size: 10, search: '', ordering: '' });

    await userEvent.click(screen.getByRole('button', { name: 'Foiz' }));
    await waitFor(() => expect(resultsApi.getTestResults.mock.calls.at(-1)[1].ordering).toBe('percentage'));
    await userEvent.type(screen.getByRole('searchbox', { name: "O'quvchini qidirish" }), 'ali');
    await waitFor(() => expect(resultsApi.getTestResults.mock.calls.at(-1)[1]).toMatchObject({ search: 'ali', ordering: 'percentage', page: 1 }));
  });

  it('natijalar bo‘sh: bo‘sh holat; savollar bo‘sh: bo‘sh holat', async () => {
    testsApi.listTestQuestions.mockResolvedValue(page([]));
    resultsApi.getTestResults.mockResolvedValue(page([], { summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 0 } }));
    renderDetail();
    expect(await screen.findByText("Bu testda hali savollar yo'q")).toBeInTheDocument();
    expect(await screen.findByText("Hali natijalar yo'q")).toBeInTheDocument();
    // Urinish yo'q: "0%" emas, "—" (dashboard bilan izchil)
    const kpis = document.querySelector('.kpi-grid');
    expect(kpis).not.toHaveTextContent('0%');
    for (const label of ["O'rtacha natija", 'Eng yuqori', 'Eng past']) {
      const card = screen.getByText(label).closest('.stat-card');
      expect(card).toHaveTextContent('—');
    }
    expect(screen.getByText('Urinishlar').closest('.stat-card')).toHaveTextContent('0');
  });

  it('bo‘limlar mustaqil: natijalar xatosi savollarni yashirmaydi, qayta urinish ishlaydi', async () => {
    resultsApi.getTestResults.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    expect(await screen.findByText('Tub sonlar')).toBeInTheDocument();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Serverda xatolik');
    await userEvent.click(within(alert).getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Vali')).toBeInTheDocument();
  });

  it('404: "Test topilmadi" (qayta urinish tugmasisiz)', async () => {
    testsApi.getTest.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Test topilmadi');
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).toBeNull();
    expect(screen.getByRole('link', { name: /testlar ro'yxatiga qaytish/i })).toBeInTheDocument();
  });

  it('tarmoq xatosi: qayta urinish bor', async () => {
    testsApi.getTest.mockRejectedValueOnce({ isAxiosError: true, code: 'ERR_NETWORK', request: {} });
    renderDetail();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverga ulanib bo');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('heading', { name: 'Algebra 1' })).toBeInTheDocument();
  });

  it('sahifa sarlavhasi (document.title) test nomi bilan', async () => {
    renderDetail();
    await screen.findByRole('heading', { name: 'Algebra 1' });
    await waitFor(() => expect(document.title).toBe('Algebra 1 — test | BM Examer'));
  });

  it('a11y: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <AdminTestDetail />
      </main>,
      { route: '/admin/tests/5', path: '/admin/tests/:id' },
    );
    await screen.findByText('Vali');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
