import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import StudentResults from './StudentResults';
import * as resultsApi from '../../api/results';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getMyResults: vi.fn() }));

const student = makeUser('student', { id: 3, first_name: 'Ali', last_name: 'Valiyev' });
const R = (id, extra = {}) => ({
  id,
  test: 1,
  test_title: 'Algebra',
  test_code: 'BM-AAA111',
  subject_name: 'Matematika',
  attempt_number: id,
  started_at: `2026-03-${String(id).padStart(2, '0')}T09:00:00Z`,
  finished_at: `2026-03-${String(id).padStart(2, '0')}T09:20:00Z`,
  duration_seconds: 1200,
  score: 6,
  max_score: 10,
  percentage: 60,
  total_questions: 10,
  correct_answers: 6,
  answers_locked: false,
  ...extra,
});

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname + loc.search}</div>;
}
const renderList = (route = '/student/results') =>
  renderPage(
    <>
      <Routes>
        <Route path="/student/results" element={<StudentResults />} />
      </Routes>
      <Probe />
    </>,
    { user: student, route },
  );

/** Jadval so'rovi (page_size = sahifa hajmi) va umumiy ko'rinish so'rovi (page_size = 200) ni ajratadi. */
const tableCalls = () => resultsApi.getMyResults.mock.calls.map((c) => c[0]).filter((p) => p.page_size !== 200);
const overviewCalls = () => resultsApi.getMyResults.mock.calls.map((c) => c[0]).filter((p) => p.page_size === 200);

const DATA = [R(1, { percentage: 40, score: 4 }), R(2, { percentage: 70, score: 7 }), R(3, { percentage: 100, score: 10, correct_answers: 10 })];

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getMyResults.mockImplementation(async (p) => {
    let rows = DATA;
    if (p.test) rows = rows.filter((r) => String(r.test) === String(p.test));
    return page(rows);
  });
});

describe('StudentResults (tor ekran: kartalar)', () => {
  const original = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it('jadval o‘rniga kartalar: nom, urinish, foiz, ball, to‘g‘ri/jami, holat, havolalar', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([R(1, { answers_locked: true, correct_answers: undefined }), R(2)]));
    renderList();
    const list = await screen.findByRole('list', { name: 'Natijalar tarixi' });
    expect(screen.queryByRole('table')).toBeNull();
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const locked = cards.find((c) => /1-urinish/.test(c.textContent));
    expect(locked).toHaveTextContent('Qulflangan');
    expect(locked).toHaveTextContent('60%');
    expect(locked).toHaveTextContent('6 / 10');
    expect(within(locked).getByRole('link', { name: 'Batafsil: Algebra, 1-urinish' })).toHaveAttribute('href', '/student/results/1');
    expect(within(locked).getByRole('link', { name: 'Reyting: Algebra' })).toHaveAttribute('href', '/student/tests/1/leaderboard');
    const open = cards.find((c) => /2-urinish/.test(c.textContent));
    expect(open).toHaveTextContent('Ochiq');
    expect(open).toHaveTextContent('6 / 10');
  });

  it('tartiblash: Select (jadval sarlavhalari yo‘q) ordering ni o‘zgartiradi', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('list', { name: 'Natijalar tarixi' });
    await user.selectOptions(screen.getByLabelText('Tartiblash'), '-percentage');
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ ordering: '-percentage', page: 1 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('ordering=-percentage');
  });

  it('bo‘sh natija (filtr): tushuntirish; axe', async () => {
    resultsApi.getMyResults.mockImplementation(async (p) => (p.page_size === 200 ? page(DATA) : page([])));
    const { container } = renderList('/student/results?search=zzz');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('axe: kartalar ro‘yxati', async () => {
    const { container } = renderList();
    await screen.findByRole('list', { name: 'Natijalar tarixi' });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('StudentResults (tarix)', () => {
  it('sarlavha, ro‘yxat: nom+kod, urinish, ball, foiz, to‘g‘ri/jami, vaqt, sana, javoblar holati', async () => {
    renderList();
    await waitFor(() => expect(document.title).toBe('Natijalarim | BM Examer'));
    const table = await screen.findByRole('table', { name: 'Natijalar tarixi' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    const first = rows.find((r) => /3-urinish/.test(r.textContent));
    expect(first).toHaveTextContent('Algebra');
    expect(first).toHaveTextContent('BM-AAA111');
    expect(first).toHaveTextContent('10 / 10');
    expect(first).toHaveTextContent('100%');
    expect(first).toHaveTextContent('10 / 10'); // to'g'ri / jami
    expect(first).toHaveTextContent('20 daq 0 s');
    expect(first).toHaveTextContent('Ochiq');
    expect(within(first).getByRole('link', { name: 'Batafsil: Algebra, 3-urinish' })).toHaveAttribute('href', '/student/results/3');
    expect(within(first).getByRole('link', { name: 'Reyting: Algebra' })).toHaveAttribute('href', '/student/tests/1/leaderboard');
  });

  it('summary kartalar: jami, o‘rtacha, eng yaxshi (qo‘lda hisoblangan)', async () => {
    renderList();
    const sec = (await screen.findByText('Jami urinishlar')).closest('.kpi-grid');
    // (40 + 70 + 100) / 3 = 70
    await waitFor(() => expect(sec).toHaveTextContent('Jami urinishlar3'));
    expect(sec).toHaveTextContent("O'rtacha natija70%");
    expect(sec).toHaveTextContent('Eng yaxshi natija100%');
    expect(sec).toHaveTextContent('Algebra, 3-urinish');
  });

  it('javoblar holatlari: qulflangan (ikonka+matn), faqat ball; to‘g‘ri/jami yashirin', async () => {
    resultsApi.getMyResults.mockResolvedValue(
      page([R(1, { answers_locked: true, correct_answers: undefined }), R(2, { correct_answers: undefined, answers_locked: false })]),
    );
    renderList();
    const table = await screen.findByRole('table', { name: 'Natijalar tarixi' });
    const rows = within(table).getAllByRole('row').slice(1);
    const locked = rows.find((r) => /1-urinish/.test(r.textContent));
    expect(locked).toHaveTextContent('Qulflangan');
    expect(locked).toHaveTextContent("ko'rsatilmaydi");
    const score = rows.find((r) => /2-urinish/.test(r.textContent));
    expect(score).toHaveTextContent('Faqat ball');
  });

  it('progress grafigi: aria-label nuqtalar bilan va jadval muqobili', async () => {
    const user = userEvent.setup();
    renderList();
    const fig = await screen.findByRole('figure', { name: /Natijalar dinamikasi/ });
    const label = within(fig).getByRole('img').getAttribute('aria-label');
    expect(label).toContain('3 ta urinish');
    expect(label).toContain('1-urinish: 40%');
    expect(label).toContain('2-urinish: 70%');
    expect(label).toContain('3-urinish: 100%');
    await user.click(within(fig).getByRole('button', { name: /jadval ko'rinishi/i }));
    expect(within(fig).getAllByRole('row')).toHaveLength(4);
  });

  it('1 ta urinish: grafik o‘rniga "kamida 2 ta urinish kerak"', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([R(1)]));
    renderList();
    expect(await screen.findByText('Grafik uchun kamida 2 ta urinish kerak')).toBeInTheDocument();
  });

  it('200+ urinish: grafik so‘nggi 50 ta nuqta bilan, izoh bor; jami son serverdan', async () => {
    const many = Array.from({ length: 200 }, (_, i) => R(i + 1, { percentage: i % 100, finished_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }));
    resultsApi.getMyResults.mockImplementation(async (p) => (p.page_size === 200 ? { count: 260, results: many } : page(many.slice(0, 10), { count: 260 })));
    const user = userEvent.setup();
    renderList();
    const fig = await screen.findByRole('figure', { name: /Natijalar dinamikasi/ });
    expect(fig).toHaveTextContent("So'nggi 50 ta urinish ko'rsatilgan (jami 260 ta)");
    expect(within(fig).getByRole('img').getAttribute('aria-label')).toContain('50 ta urinish');
    await user.click(within(fig).getByRole('button', { name: /jadval ko'rinishi/i }));
    expect(within(fig).getAllByRole('row')).toHaveLength(51);
    expect(screen.getByText('Jami urinishlar').closest('.kpi-grid')).toHaveTextContent('260');
    expect(screen.getByText("O'rtacha natija").closest('.stat-card')).toHaveTextContent("so'nggi 200 urinish");
  });

  it('standart so‘rov: tartib -finished_at, sahifa 1, hajm 10, filtrsiz; aria-sort', async () => {
    renderList();
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    expect(tableCalls()[0]).toEqual({ page: 1, page_size: 10, test: '', search: '', ordering: '-finished_at' });
    expect(screen.getByRole('columnheader', { name: /Tugagan/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('columnheader', { name: /Natija/ })).toHaveAttribute('aria-sort', 'none');
  });

  it('tartib: sarlavha bosilsa ordering URL va so‘rovga yoziladi; takror bosish kamayish', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    await user.click(within(screen.getByRole('columnheader', { name: /Natija/ })).getByRole('button'));
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ ordering: 'percentage', page: 1 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('ordering=percentage');
    expect(screen.getByRole('columnheader', { name: /Natija/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(screen.getByRole('columnheader', { name: /Natija/ })).getByRole('button'));
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ ordering: '-percentage' }));
    await user.click(within(screen.getByRole('columnheader', { name: /Ball/ })).getByRole('button'));
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ ordering: 'score' }));
  });

  it('noto‘g‘ri ordering/test URL qiymati xavfsiz standartga tushadi', async () => {
    renderList('/student/results?ordering=hack&test=abc');
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    expect(tableCalls()[0]).toMatchObject({ ordering: '-finished_at', test: '' });
  });

  it('test bo‘yicha filtr: variantlar o‘zi yechgan testlardan; so‘rov, URL, grafik shu test bo‘yicha', async () => {
    const user = userEvent.setup();
    resultsApi.getMyResults.mockImplementation(async (p) => {
      const all = [R(1), R(2), R(3, { test: 2, test_title: 'Fizika', test_code: 'BM-BBB222' })];
      return page(p.test ? all.filter((r) => String(r.test) === String(p.test)) : all);
    });
    renderList('/student/results?page=2');
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    const select = screen.getByLabelText("Test bo'yicha");
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Barcha testlar', 'Algebra', 'Fizika']));
    await user.selectOptions(select, '2');
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ test: '2', page: 1 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('test=2');
    expect(screen.getByTestId('loc')).not.toHaveTextContent('page=');
    await waitFor(() => expect(overviewCalls().some((p) => p.test === '2')).toBe(true));
    const fig = await screen.findByRole('figure', { name: /Natijalar dinamikasi/ });
    expect(fig).toHaveTextContent('Fizika'); // izoh: tanlangan test nomi
    // variantlar filtr tanlanganda ham qisqarmaydi
    expect(within(select).getAllByRole('option')).toHaveLength(3);
  });

  it('qidiruv URL ga yoziladi va so‘rovga uzatiladi', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    await user.type(screen.getByRole('searchbox', { name: 'Natijalarni qidirish' }), 'alg{Enter}');
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ search: 'alg', page: 1 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('search=alg');
  });

  it('URL dan filtrlar tiklanadi', async () => {
    renderList('/student/results?search=fizika&test=2&ordering=score&page=3&page_size=20');
    await waitFor(() => expect(tableCalls().length).toBeGreaterThan(0));
    expect(tableCalls()[0]).toEqual({ page: 3, page_size: 20, test: '2', search: 'fizika', ordering: 'score' });
    expect(screen.getByRole('searchbox', { name: 'Natijalarni qidirish' })).toHaveValue('fizika');
  });

  it('sahifalash: keyingi sahifa so‘rovi', async () => {
    const user = userEvent.setup();
    resultsApi.getMyResults.mockImplementation(async (p) => ({ count: 25, results: [R(p.page || 1)] }));
    renderList();
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    await user.click(screen.getByRole('button', { name: 'Keyingi sahifa' }));
    await waitFor(() => expect(tableCalls().at(-1)).toMatchObject({ page: 2, page_size: 10 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('page=2');
    expect(screen.getByText('11–20 / 25')).toBeInTheDocument();
  });

  it('hali natija yo‘q: bo‘sh holat + testlarga havola, grafik/jadval yo‘q', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([]));
    renderList();
    expect(await screen.findByText('Hali test topshirmagansiz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Testlarga o'tish" })).toHaveAttribute('href', '/student/tests');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it('qidiruv natijasiz: "Hech narsa topilmadi" (umumiy bo‘sh holat emas)', async () => {
    resultsApi.getMyResults.mockImplementation(async (p) => (p.page_size === 200 ? page(DATA) : page([])));
    renderList('/student/results?search=zzz');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
    expect(screen.queryByText('Hali test topshirmagansiz')).toBeNull();
  });

  it('yuklanish: skeleton + status', async () => {
    resultsApi.getMyResults.mockReturnValue(new Promise(() => {}));
    renderList();
    expect((await screen.findAllByText(/yuklanmoqda/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole('table', { name: 'Natijalar tarixi' }).closest('.data-table')).toHaveAttribute('aria-busy', 'true');
  });

  it('jadval xatosi: xabar + "Qayta urinish" qayta so‘raydi', async () => {
    const user = userEvent.setup();
    resultsApi.getMyResults.mockImplementation(async (p) => {
      if (p.page_size !== 200 && !resultsApi.getMyResults.__retry) throw apiError(500, { detail: 'Server xatosi' });
      return page(DATA);
    });
    renderList();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Serverda xatolik');
    resultsApi.getMyResults.__retry = true;
    await user.click(within(alert).getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByRole('table', { name: 'Natijalar tarixi' })).toBeInTheDocument();
    delete resultsApi.getMyResults.__retry;
  });

  it('mavjud bo‘lmagan ?test= (400): tushuntirish + "Filtrni tozalash" filtrni olib tashlaydi', async () => {
    const user = userEvent.setup();
    resultsApi.getMyResults.mockImplementation(async (p) => {
      if (p.test) throw apiError(400, { test: ["Noto'g'ri tanlov."] });
      return page(DATA);
    });
    renderList('/student/results?test=9999');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bunday test topilmadi');
    expect(screen.getAllByRole('alert')).toHaveLength(1); // ko'rsatkichlar xatosi alohida chiqmaydi
    await user.click(within(alert).getByRole('button', { name: 'Filtrni tozalash' }));
    expect(await screen.findByRole('table', { name: 'Natijalar tarixi' })).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('/student/results');
    expect(screen.getByTestId('loc')).not.toHaveTextContent('test=');
  });

  it('ko‘rsatkichlar xatosi jadvaldan mustaqil', async () => {
    resultsApi.getMyResults.mockImplementation(async (p) => {
      if (p.page_size === 200) throw apiError(500, { detail: 'Statistika xatosi' });
      return page(DATA);
    });
    renderList();
    expect(await screen.findByRole('table', { name: 'Natijalar tarixi' })).toBeInTheDocument();
    expect(await screen.findByText("Ko'rsatkichlarni yuklab bo'lmadi")).toBeInTheDocument();
  });

  it('axe (jsdom)', async () => {
    const { container } = renderList();
    await screen.findByRole('table', { name: 'Natijalar tarixi' });
    await screen.findByRole('figure', { name: /Natijalar dinamikasi/ });
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });

  it('axe: bo‘sh holat', async () => {
    resultsApi.getMyResults.mockResolvedValue(page([]));
    const { container } = renderList();
    await screen.findByText('Hali test topshirmagansiz');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
