import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import TeacherResults from './TeacherResults';
import * as testsApi from '../../api/tests';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ listTests: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const T = (id, title, extra = {}) => ({ id, title, test_code: `BM-00000${id}`, status: 'active', created_at: '2026-04-01T10:00:00Z', attempts_count: 3, ...extra });
const ROWS = [T(1, 'Algebra'), T(2, 'Geometriya', { status: 'draft', attempts_count: 0 })];
const lastParams = () => testsApi.listTests.mock.calls.at(-1)[0];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderList = (route = '/teacher/results') =>
  renderPage(
    <Routes>
      <Route path="/teacher/results" element={<TeacherResults />} />
      <Route path="/teacher/tests/:id" element={<Where />} />
    </Routes>,
    { route, user: teacher },
  );

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTests.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('TeacherResults', () => {
  it('testlar ro‘yxati: nom, kod, holat, urinishlar; urinishsiz belgi; natijalar havolasi', async () => {
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(within(row).getByText('BM-000001')).toBeInTheDocument();
    expect(within(row).getByText('Faol')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: "Natijalarni ko'rish: Algebra" })).toHaveAttribute('href', '/teacher/tests/1?tab=results');
    expect(within(screen.getByRole('row', { name: /Geometriya/ })).getByText("Urinish yo'q")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Natijalar | BM Examer'));
  });

  it('standart parametrlar va URL filtrlari', async () => {
    renderList('/teacher/results?status=active&search=alg&ordering=title&page=2&page_size=10');
    await screen.findByText('Algebra');
    expect(lastParams()).toEqual({ page: 2, page_size: 10, search: 'alg', status: 'active', ordering: 'title' });
    expect(screen.getByLabelText("Holat bo'yicha")).toHaveValue('active');
  });

  it('qator bosilganda test natijalari tabiga o‘tadi', async () => {
    const user = userEvent.setup();
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra/ });
    await user.click(within(row).getAllByRole('cell')[2]);
    expect(await screen.findByTestId('where')).toHaveTextContent('/teacher/tests/1?tab=results');
  });

  it('holat filtri 1-sahifaga qaytaradi', async () => {
    const user = userEvent.setup();
    renderList('/teacher/results?page=3');
    await screen.findByText('Algebra');
    await user.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'Yakunlangan');
    await waitFor(() => expect(lastParams()).toMatchObject({ status: 'completed', page: 1 }));
  });

  it('bo‘sh: test yaratishga yo‘naltiradi; filtr bilan — "Hech narsa topilmadi"', async () => {
    testsApi.listTests.mockResolvedValueOnce(page([]));
    const { unmount } = renderList();
    expect(await screen.findByText('Hali test yaratmagansiz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Yangi test' })).toHaveAttribute('href', '/teacher/tests/new');
    unmount();
    testsApi.listTests.mockResolvedValueOnce(page([]));
    renderList('/teacher/results?search=zzz');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('xato va qayta urinish', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockRejectedValueOnce(apiError(500, '<html>'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Algebra')).toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = renderList();
    await screen.findByText('Algebra');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
