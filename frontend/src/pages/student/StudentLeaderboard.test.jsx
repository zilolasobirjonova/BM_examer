import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import StudentLeaderboard from './StudentLeaderboard';
import * as resultsApi from '../../api/results';
import { apiError, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getLeaderboard: vi.fn() }));

const student = makeUser('student', { id: 3 });
const TEST = { id: 7, title: 'Algebra', test_code: 'BM-AAA111' };
const ROWS = [
  { rank: 1, student: 'А. К.', username: 'а***', score: 10, percentage: 100, duration_seconds: 300, attempt_number: 1, is_me: false },
  { rank: 2, student: 'Ali Valiyev', username: 'ali', score: 8, percentage: 80, duration_seconds: 420, attempt_number: 2, is_me: true },
  { rank: 3, student: 'B. S.', username: 'b***', score: 7, percentage: 70, duration_seconds: 500, attempt_number: 1, is_me: false },
  { rank: 4, student: 'c***', username: 'c***', score: 5, percentage: 50, duration_seconds: null, attempt_number: 1, is_me: false },
];

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}
const renderBoard = (route = '/student/tests/7/leaderboard') =>
  renderPage(
    <>
      <Routes>
        <Route path="/student/tests/:id/leaderboard" element={<StudentLeaderboard />} />
      </Routes>
      <Probe />
    </>,
    { user: student, route },
  );

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getLeaderboard.mockResolvedValue({ count: 4, results: ROWS, test: TEST });
});

describe('StudentLeaderboard', () => {
  it('sarlavha, so‘rov parametrlari, maxfiylik izohi, document.title', async () => {
    renderBoard();
    expect(await screen.findByRole('table', { name: 'Test reytingi' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Reyting' })).toBeInTheDocument();
    expect(screen.getByText('Algebra · BM-AAA111')).toBeInTheDocument();
    expect(screen.getByText(/Maxfiylik uchun boshqa o'quvchilarning ismi qisqartirilgan/)).toBeInTheDocument();
    expect(resultsApi.getLeaderboard.mock.calls[0][0]).toBe('7');
    expect(resultsApi.getLeaderboard.mock.calls[0][1]).toEqual({ page: 1, page_size: 20 });
    await waitFor(() => expect(document.title).toBe('Reyting: Algebra | BM Examer'));
  });

  it('qatorlar: maskalangan ism o‘zgarishsiz (kirill ham), o‘z qatori "Siz" + ajratilgan', async () => {
    renderBoard();
    const table = await screen.findByRole('table', { name: 'Test reytingi' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('А. К.');
    expect(rows[0]).toHaveTextContent('100%');
    expect(rows[0]).not.toHaveTextContent('Siz');
    expect(rows[1]).toHaveTextContent('Ali Valiyev');
    expect(rows[1]).toHaveTextContent('Siz');
    expect(rows[1]).toHaveTextContent('2-urinish');
    expect(rows[1]).toHaveClass('leader-me');
    expect(rows[0]).not.toHaveClass('leader-me');
    expect(rows[2]).toHaveTextContent('B. S.');
    expect(rows[3]).toHaveTextContent('c***');
    expect(rows[3]).toHaveTextContent('—'); // vaqt yo'q
    expect(rows[1]).toHaveTextContent('7 daq 0 s');
  });

  it('top-3: medal ikonka + matnli ma‘no (faqat rang emas); 4-o‘rin oddiy', async () => {
    renderBoard();
    const table = await screen.findByRole('table', { name: 'Test reytingi' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent("1-o'rin, oltin medal");
    expect(rows[1]).toHaveTextContent("2-o'rin, kumush medal");
    expect(rows[2]).toHaveTextContent("3-o'rin, bronza medal");
    expect(rows[3]).toHaveTextContent("4-o'rin");
    expect(rows[3]).not.toHaveTextContent('medal');
    expect(rows[0].querySelector('svg')).toBeInTheDocument();
  });

  it('sahifalash: page parametri URL va so‘rovga', async () => {
    const user = userEvent.setup();
    resultsApi.getLeaderboard.mockResolvedValue({ count: 45, results: ROWS, test: TEST });
    renderBoard();
    await screen.findByRole('table', { name: 'Test reytingi' });
    await user.click(screen.getByRole('button', { name: 'Keyingi sahifa' }));
    await waitFor(() => expect(resultsApi.getLeaderboard.mock.calls.at(-1)[1]).toEqual({ page: 2, page_size: 20 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('page=2');
  });

  it('404: "Reyting mavjud emas" tushuntirishi (hali yechmagan yoki draft) + testlarga havola', async () => {
    resultsApi.getLeaderboard.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderBoard();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Reyting mavjud emas');
    expect(alert).toHaveTextContent('avval shu testni kamida bir marta yakunlashingiz kerak');
    expect(within(alert).queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: "Testlarga o'tish" })).toHaveAttribute('href', '/student/tests');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('1-sahifadan keyingi sahifada 404: "sahifa mavjud emas" + 1-sahifaga qaytish', async () => {
    const user = userEvent.setup();
    resultsApi.getLeaderboard.mockImplementation(async (id, p) => {
      if (p.page > 1) throw apiError(404, { detail: 'Invalid page.' });
      return { count: 4, results: ROWS, test: TEST };
    });
    renderBoard('/student/tests/7/leaderboard?page=5');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bu sahifa mavjud emas');
    await user.click(within(alert).getByRole('button', { name: '1-sahifaga qaytish' }));
    expect(await screen.findByRole('table', { name: 'Test reytingi' })).toBeInTheDocument();
  });

  it('yaroqsiz id: so‘rov yuborilmaydi', async () => {
    renderBoard('/student/tests/abc/leaderboard');
    expect(await screen.findByRole('alert')).toHaveTextContent('Reyting mavjud emas');
    expect(resultsApi.getLeaderboard).not.toHaveBeenCalled();
  });

  it('500: qayta urinish', async () => {
    const user = userEvent.setup();
    resultsApi.getLeaderboard.mockRejectedValueOnce(apiError(500, {})).mockResolvedValue({ count: 4, results: ROWS, test: TEST });
    renderBoard();
    await user.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('table', { name: 'Test reytingi' })).toBeInTheDocument();
  });

  it('bo‘sh reyting', async () => {
    resultsApi.getLeaderboard.mockResolvedValue({ count: 0, results: [], test: TEST });
    renderBoard();
    expect(await screen.findByText('Reytingda hali hech kim yo‘q')).toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = renderBoard();
    await screen.findByRole('table', { name: 'Test reytingi' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentLeaderboard (tor ekran: kartalar)', () => {
  const original = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it('jadval o‘rniga kartalar: medal, maskalangan ism, "Siz", foiz, ball, vaqt, urinish; axe', async () => {
    const { container } = renderBoard();
    const list = await screen.findByRole('list', { name: 'Test reytingi' });
    expect(screen.queryByRole('table')).toBeNull();
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(4);
    expect(cards[0]).toHaveTextContent("1-o'rin, oltin medal");
    expect(cards[0]).toHaveTextContent('А. К.');
    expect(cards[1]).toHaveTextContent('Ali Valiyev');
    expect(cards[1]).toHaveTextContent('Siz');
    expect(cards[1]).toHaveTextContent('7 daq 0 s');
    expect(cards[1]).toHaveTextContent('2-urinish');
    expect(cards[1]).toHaveClass('leader-me-card');
    expect(cards[0]).not.toHaveTextContent('Siz');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
