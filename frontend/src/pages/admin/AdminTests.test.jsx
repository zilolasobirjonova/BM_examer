import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import AdminTests from './AdminTests';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/tests', () => ({ listTests: vi.fn(), getTest: vi.fn(), listTestQuestions: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));

const T = (id, title, extra = {}) => ({
  id,
  title,
  subject: 1,
  subject_name: 'Matematika',
  created_by: 7,
  created_by_name: 'teach',
  test_code: `BM-00000${id}`,
  duration_minutes: 45,
  difficulty: 'medium',
  status: 'active',
  max_attempts: 1,
  show_results: 'score_only',
  questions_count: 12,
  created_at: '2026-04-01T10:00:00Z',
  ...extra,
});
const ROWS = [T(1, 'Algebra', { status: 'draft', difficulty: 'hard' }), T(2, 'Geometriya', { status: 'completed', difficulty: 'easy' })];
const lastParams = () => testsApi.listTests.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTests.mockImplementation(() => Promise.resolve(page(ROWS)));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }, { id: 2, name: 'Fizika' }]));
});

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
const renderList = () =>
  renderPage(
    <Routes>
      <Route path="/admin/tests" element={<AdminTests />} />
      <Route path="/admin/tests/:id" element={<Where />} />
    </Routes>,
    { route: '/admin/tests' },
  );

describe('AdminTests', () => {
  it('yuklanish -> ro‘yxat: nom, kod, fan, o‘qituvchi, status/qiyinlik badge, davomiylik, savollar', async () => {
    const d = deferred();
    testsApi.listTests.mockReturnValueOnce(d.promise);
    renderList();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page(ROWS));
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(within(row).getByText('BM-000001')).toBeInTheDocument();
    expect(within(row).getByText('Matematika')).toBeInTheDocument();
    expect(within(row).getByText('@teach')).toBeInTheDocument();
    expect(within(row).getByText('Qoralama')).toBeInTheDocument();
    expect(within(row).getByText('Qiyin')).toBeInTheDocument();
    expect(within(row).getByText('45 daq')).toBeInTheDocument();
    expect(within(row).getByText('12')).toBeInTheDocument();
  });

  it('bo‘sh, filtr bilan bo‘sh va xato holatlari', async () => {
    testsApi.listTests.mockResolvedValueOnce(page([]));
    const { unmount } = renderList();
    expect(await screen.findByText("Hozircha testlar yo'q")).toBeInTheDocument();
    unmount();

    testsApi.listTests.mockRejectedValueOnce(apiError(500, '<html>'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Algebra')).toBeInTheDocument();
  });

  it('boshlang‘ich parametrlar va fan filtri variantlari (fanlar ro‘yxatidan)', async () => {
    renderList();
    await screen.findByText('Algebra');
    expect(testsApi.listTests.mock.calls[0][0]).toEqual({
      page: 1,
      page_size: 20,
      search: '',
      status: '',
      subject: '',
      difficulty: '',
      ordering: '-created_at',
    });
    const subject = screen.getByLabelText("Fan bo'yicha");
    await waitFor(() => expect(within(subject).getByRole('option', { name: 'Fizika' })).toBeInTheDocument());
  });

  it('holat, fan, qiyinlik va qidiruv parametrlari to‘g‘ri yuboriladi', async () => {
    renderList();
    await screen.findByText('Algebra');
    await userEvent.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'active');
    await waitFor(() => expect(lastParams().status).toBe('active'));
    const subject = screen.getByLabelText("Fan bo'yicha");
    await waitFor(() => expect(within(subject).getByRole('option', { name: 'Fizika' })).toBeInTheDocument());
    await userEvent.selectOptions(subject, '2');
    await waitFor(() => expect(lastParams().subject).toBe('2'));
    await userEvent.selectOptions(screen.getByLabelText("Qiyinlik bo'yicha"), 'hard');
    await waitFor(() => expect(lastParams().difficulty).toBe('hard'));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Testni qidirish' }), 'BM-1');
    await waitFor(() => expect(lastParams()).toMatchObject({ search: 'BM-1', status: 'active', subject: '2', difficulty: 'hard', page: 1 }));
  });

  it('tartiblash: Davomiyligi / Yaratilgan', async () => {
    renderList();
    await screen.findByText('Algebra');
    await userEvent.click(screen.getByRole('button', { name: 'Davomiyligi' }));
    await waitFor(() => expect(lastParams().ordering).toBe('duration_minutes'));
    expect(screen.getByRole('columnheader', { name: 'Davomiyligi' })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sahifa hajmi o‘zgarsa 1-sahifa va page_size', async () => {
    testsApi.listTests.mockResolvedValue(page(ROWS, { count: 80 }));
    renderList();
    await screen.findByText('Algebra');
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(lastParams().page).toBe(2));
    await userEvent.selectOptions(screen.getByLabelText('Sahifada'), '10');
    await waitFor(() => expect(lastParams()).toMatchObject({ page: 1, page_size: 10 }));
  });

  it('STALE: tez filtr o‘zgarishida eski javob yangisini bosmaydi', async () => {
    const slow = deferred();
    testsApi.listTests
      .mockImplementationOnce(() => Promise.resolve(page(ROWS)))
      .mockImplementationOnce(() => slow.promise)
      .mockImplementationOnce(() => Promise.resolve(page([T(2, 'Geometriya')])));
    renderList();
    await screen.findByText('Algebra');
    await userEvent.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'draft');
    await userEvent.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'completed');
    await waitFor(() => expect(screen.queryByText('Algebra')).toBeNull());
    slow.resolve(page([T(1, 'Algebra')]));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Algebra')).toBeNull();
    expect(screen.getByText('Geometriya')).toBeInTheDocument();
  });

  it('nom havolasi tafsilotga olib boradi; qator bosilsa ham', async () => {
    renderList();
    await screen.findByText('Algebra');
    expect(screen.getByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/admin/tests/1');
    await userEvent.click(screen.getByText('Geometriya', { selector: 'a' }).closest('tr').querySelector('td:nth-child(2)'));
    expect(await screen.findByTestId('where')).toHaveTextContent('/admin/tests/2');
  });

  it('faqat o‘qish: yaratish/o‘chirish tugmalari yo‘q', async () => {
    renderList();
    await screen.findByText('Algebra');
    expect(screen.queryByRole('button', { name: /o'chirish|qo'shish|yaratish|tahrirlash/i })).toBeNull();
  });

  it('a11y: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <AdminTests />
      </main>,
    );
    await screen.findByText('Algebra');
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
