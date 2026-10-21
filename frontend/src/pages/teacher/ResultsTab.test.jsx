import { beforeEach, describe, expect, it, vi } from 'vitest';

import { screen, waitFor, within } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import { useLocation } from 'react-router-dom';

import { Toaster } from 'react-hot-toast';

import ResultsTab from './ResultsTab';

import * as resultsApi from '../../api/results';

import * as downloadApi from '../../api/download';

import * as clipboard from '../../utils/clipboard';

import { apiError, deferred, renderPage } from '../../test/renderPage';

import { axeViolations, formatViolations } from '../../test/axe';

import { makeUser } from '../../test/renderApp';



vi.mock('../../api/results', () => ({ getTestResults: vi.fn(), resultsExportUrl: (id) => `/results/test/${id}/export/` }));

vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));



const teacher = makeUser('teacher', { id: 7 });

const TEST = { id: 5, title: 'Algebra', test_code: 'BM-AAA111', status: 'completed' };

const A = (id, rank, name, username, pct, extra = {}) => ({

  id,

  rank,

  student: { id: id + 100, username, full_name: name },

  attempt_number: 1,

  score: pct / 10,

  max_score: 10,

  percentage: pct,

  correct_answers: Math.round(pct / 10),

  total_questions: 10,

  duration_seconds: 125,

  tab_switches: 0,

  finished_at: '2026-04-02T10:30:00Z',

  ...extra,

});

const ROWS = [

  A(1, 1, 'Dilnoza Oʻktamova', 'dilnoza', 90),

  A(2, 2, 'Азиз Каримов', 'aziz', 60, { tab_switches: 3, attempt_number: 2 }),

  A(3, 3, 'Bobur', 'bobur', 20, { duration_seconds: 3725 }),

];

const SUMMARY = { attempts: 3, students: 3, avg_percentage: 56.666, max_percentage: 90, min_percentage: 20, max_score: 10 };

const resp = (results = ROWS, extra = {}) => ({ count: results.length, next: null, previous: null, results, test: { id: 5, title: 'Algebra', test_code: 'BM-AAA111' }, summary: SUMMARY, ...extra });

const lastMain = () => resultsApi.getTestResults.mock.calls.filter((c) => c[1].page_size !== 200).at(-1)[1];



function Where() {

  const loc = useLocation();

  return <p data-testid="where">{loc.pathname + loc.search}</p>;

}

const renderTab = (route = '/teacher/tests/5?tab=results', test = TEST) =>

  renderPage(

    <>

      <ResultsTab test={test} />

      <Where />

      <Toaster />

    </>,

    { route, user: teacher },

  );



beforeEach(() => {

  vi.clearAllMocks();

  resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp()));

});



describe('ResultsTab: summary va jadval', () => {

  it('summary kartalar: urinishlar, o‘quvchilar, o‘rtacha/eng yuqori/eng past', async () => {

    renderTab();

    await screen.findByRole('row', { name: /Bobur/ });

    const card = (name) => screen.getByText(name, { selector: '.stat-card__label' }).closest('.stat-card');

    expect(card('Urinishlar')).toHaveTextContent('3');

    expect(card("O'quvchilar")).toHaveTextContent('3');

    expect(card("O'rtacha natija")).toHaveTextContent('56.7%');

    expect(card('Eng yuqori')).toHaveTextContent('90%');

    expect(card('Eng past')).toHaveTextContent('20%');

  });



  it('reyting jadvali: rank, to‘liq ism + @login, urinish, ball, foiz, to‘g‘ri/jami, davomiylik, tab badge, vaqt', async () => {

    renderTab();

    const row1 = await screen.findByRole('row', { name: /Dilnoza/ });

    const cells = within(row1).getAllByRole('cell');

    expect(cells[0]).toHaveTextContent('1');

    expect(within(row1).getByRole('link')).toHaveAttribute('href', '/teacher/tests/5/attempts/1');

    expect(within(row1).getByText('@dilnoza')).toBeInTheDocument();

    expect(within(row1).getByText('1-urinish')).toBeInTheDocument();

    expect(cells[3]).toHaveTextContent('9 / 10'); // ball

    expect(within(row1).getByText('90%')).toBeInTheDocument();

    expect(cells[5]).toHaveTextContent('9 / 10'); // to'g'ri / jami

    expect(within(row1).getByText('02:05')).toBeInTheDocument();

    expect(within(row1).getAllByText('0')).toHaveLength(2); // tab almashtirish + qurilma almashtirish

    const row2 = screen.getByRole('row', { name: /Азиз/ });

    expect(within(row2).getByText('@aziz')).toBeInTheDocument();

    expect(within(row2).getByText('2-urinish')).toBeInTheDocument();

    expect(within(row2).getByText(/3 marta/)).toBeInTheDocument();

    expect(within(screen.getByRole('row', { name: /Bobur/ })).getByText('1:02:05')).toBeInTheDocument();

  });



  it('qurilma almashtirish ustuni: >0 bo‘lsa "N marta" belgisi + signal izohi; 0 bo‘lsa oddiy "0"', async () => {
    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp([ROWS[0], { ...ROWS[1], device_switches: 2 }])));
    renderTab();
    const row2 = await screen.findByRole('row', { name: /Азиз/ });
    expect(screen.getByRole('columnheader', { name: 'Qurilma almashtirish' })).toBeInTheDocument();
    expect(within(row2).getByText(/2 marta/)).toBeInTheDocument();
    expect(screen.getByText(/signal, qat'iy dalil emas/)).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Dilnoza/ })).queryByText(/2 marta/)).toBeNull();
  });

  it('standart so‘rov: reyting tartibi (ordering yo‘q), page_size 20', async () => {

    renderTab();

    await screen.findByText('@dilnoza');

    expect(resultsApi.getTestResults.mock.calls[0][0]).toBe(5);

    expect(lastMain()).toEqual({ page: 1, page_size: 20, search: '', ordering: '' });

  });



  it('yuklanish skeleton, xato + qayta urinish', async () => {

    const user = userEvent.setup();

    resultsApi.getTestResults.mockRejectedValueOnce(apiError(500, '<html>'));

    renderTab();

    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');

    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));

    expect(await screen.findByText('@dilnoza')).toBeInTheDocument();

  });



  it('yuklanayotganda birinchi marta jadval skeleton va status', async () => {

    const d = deferred();

    resultsApi.getTestResults.mockReturnValueOnce(d.promise);

    renderTab();

    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);

    d.resolve(resp());

    expect(await screen.findByText('@dilnoza')).toBeInTheDocument();

  });

});



describe('ResultsTab: qidiruv, tartiblash, sahifalash, URL', () => {

  it('URL query -> parametrlar va aria-sort', async () => {

    renderTab('/teacher/tests/5?tab=results&search=dil&ordering=-percentage&page=2&page_size=10');

    await screen.findByText('@dilnoza');

    expect(lastMain()).toEqual({ page: 2, page_size: 10, search: 'dil', ordering: '-percentage' });

    expect(screen.getByRole('columnheader', { name: /Natija/ })).toHaveAttribute('aria-sort', 'descending');

    expect(screen.getByRole('searchbox', { name: "O'quvchini qidirish" })).toHaveValue('dil');

  });



  it('qidiruv (debounce) search yuboradi, URL ga yozadi va 1-sahifaga qaytaradi', async () => {

    const user = userEvent.setup();

    renderTab('/teacher/tests/5?tab=results&page=2');

    await screen.findByText('@dilnoza');

    await user.type(screen.getByRole('searchbox', { name: "O'quvchini qidirish" }), 'aziz');

    await waitFor(() => expect(lastMain().search).toBe('aziz'));

    expect(lastMain().page).toBe(1);

    expect(screen.getByTestId('where')).toHaveTextContent('tab=results');

    expect(screen.getByTestId('where')).toHaveTextContent('search=aziz');

    expect(screen.getByTestId('where')).not.toHaveTextContent('page=2');

  });



  it('sarlavha bosilganda tartiblash: o‘sish, keyin kamayish', async () => {

    const user = userEvent.setup();

    renderTab();

    await screen.findByText('@dilnoza');

    await user.click(screen.getByRole('button', { name: /Natija/ }));

    await waitFor(() => expect(lastMain().ordering).toBe('percentage'));

    expect(screen.getByRole('columnheader', { name: /Natija/ })).toHaveAttribute('aria-sort', 'ascending');

    await user.click(screen.getByRole('button', { name: /Natija/ }));

    await waitFor(() => expect(lastMain().ordering).toBe('-percentage'));

    await user.click(screen.getByRole('button', { name: /Davomiyligi/ }));

    await waitFor(() => expect(lastMain().ordering).toBe('duration'));

    expect(screen.getByTestId('where')).toHaveTextContent('ordering=duration');

    // # (rank) va o'quvchi ustuni tartiblanmaydi

    expect(screen.queryByRole('button', { name: /O'quvchi/ })).toBeNull();

  });



  it('sahifalash: 2-sahifa so‘rovi va URL', async () => {

    const user = userEvent.setup();

    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp(ROWS, { count: 45, summary: { ...SUMMARY, attempts: 45 } })));

    renderTab();

    await screen.findByText('@dilnoza');

    await user.click(screen.getByRole('button', { name: 'Sahifa 2' }));

    await waitFor(() => expect(lastMain().page).toBe(2));

    expect(screen.getByTestId('where')).toHaveTextContent('page=2');

  });



  it('qidiruv natijasi bo‘sh: "Hech narsa topilmadi" (summary saqlanadi)', async () => {

    resultsApi.getTestResults.mockImplementation((id, p) => Promise.resolve(p.search ? resp([], { count: 0 }) : resp()));

    renderTab('/teacher/tests/5?tab=results&search=zzz');

    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();

    expect(screen.getByText("O'rtacha natija", { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('56.7%');

  });

});



describe('ResultsTab: bo‘sh holat va "—"', () => {

  const EMPTY = resp([], { count: 0, summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 10 } });



  it('urinish yo‘q: "Hali hech kim yechmagan", kod + nusxalash, foizlar "—"', async () => {

    const user = userEvent.setup();

    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);

    resultsApi.getTestResults.mockResolvedValue(EMPTY);

    renderTab();

    expect(await screen.findByText('Hali hech kim yechmagan')).toBeInTheDocument();

    expect(screen.getByText('BM-AAA111')).toBeInTheDocument();

    for (const name of ["O'rtacha natija", 'Eng yuqori', 'Eng past']) {

      expect(screen.getByText(name, { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('—');

    }

    expect(screen.getByText('Urinishlar', { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('0');

    await user.click(screen.getByRole('button', { name: 'Test kodini nusxalash: BM-AAA111' }));

    expect(copy).toHaveBeenCalledWith('BM-AAA111');

    expect(screen.queryByRole('table')).toBeNull();

    expect(screen.queryByRole('figure')).toBeNull();

  });



  it('qoralama testda boshqacha tushuntirish', async () => {

    resultsApi.getTestResults.mockResolvedValue(EMPTY);

    renderTab('/teacher/tests/5?tab=results', { ...TEST, status: 'draft' });

    expect(await screen.findByText(/hali qoralama/i)).toBeInTheDocument();

  });

});



describe('ResultsTab: ball taqsimoti grafigi', () => {

  it('urinishlar <= 200: page_size=200 so‘rovi va grafik (aria-label da qiymatlar)', async () => {

    renderTab();

    const fig = await screen.findByRole('figure', { name: /Ball taqsimoti/ });

    const calls = resultsApi.getTestResults.mock.calls.filter((c) => c[1].page_size === 200);

    expect(calls).toHaveLength(1);

    expect(calls[0][1]).toEqual({ page_size: 200 });

    const label = within(fig).getByRole('img').getAttribute('aria-label');

    // 90 -> 80-100, 60 -> 60-80, 20 -> 20-40

    expect(label).toContain('0-20%: 0');

    expect(label).toContain('20-40%: 1');

    expect(label).toContain('60-80%: 1');

    expect(label).toContain('80-100%: 1');

  });



  it('urinishlar > 200: grafik yashiriladi, sababi aytiladi, qo‘shimcha so‘rov yo‘q', async () => {

    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp(ROWS, { count: 201, summary: { ...SUMMARY, attempts: 201 } })));

    renderTab();

    expect(await screen.findByText(/grafigi yashirilgan/i)).toHaveTextContent('201');

    expect(screen.queryByRole('figure')).toBeNull();

    expect(resultsApi.getTestResults.mock.calls.filter((c) => c[1].page_size === 200)).toHaveLength(0);

  });



  it('aynan 200 ta bo‘lsa grafik bor', async () => {

    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp(ROWS, { count: 200, summary: { ...SUMMARY, attempts: 200 } })));

    renderTab();

    expect(await screen.findByRole('figure', { name: /Ball taqsimoti/ })).toBeInTheDocument();

  });

});



describe('ResultsTab: eksport', () => {

  it('PDF: downloadFile to‘g‘ri URL/format bilan, loading holati, muvaffaqiyat toast', async () => {

    const user = userEvent.setup();

    const d = deferred();

    downloadApi.downloadFile.mockReturnValueOnce(d.promise);

    renderTab();

    await screen.findByText('@dilnoza');

    const pdf = screen.getByRole('button', { name: 'PDF yuklab olish' });

    await user.click(pdf);

    expect(downloadApi.downloadFile).toHaveBeenCalledWith('/results/test/5/export/', { params: { format: 'pdf' }, fallbackName: 'BM-AAA111_results.pdf' });

    expect(pdf).toBeDisabled();

    expect(screen.getByRole('button', { name: 'Excel yuklab olish' })).toBeDisabled();

    d.resolve('BM-AAA111_results.pdf');

    expect(await screen.findByText('Fayl yuklab olindi: BM-AAA111_results.pdf')).toBeInTheDocument();

    await waitFor(() => expect(pdf).not.toBeDisabled());

  });



  it('Excel: xlsx format', async () => {

    const user = userEvent.setup();

    downloadApi.downloadFile.mockResolvedValue('r.xlsx');

    renderTab();

    await screen.findByText('@dilnoza');

    await user.click(screen.getByRole('button', { name: 'Excel yuklab olish' }));

    expect(downloadApi.downloadFile.mock.calls[0][1].params).toEqual({ format: 'xlsx' });

    expect(downloadApi.downloadFile.mock.calls[0][1].fallbackName).toBe('BM-AAA111_results.xlsx');

  });



  it.each([

    [429, { detail: 'x', code: 'throttled' }, /Juda ko'p urinish/],

    [404, { detail: 'Topilmadi.' }, /tegishli emas/],

    [500, '<html>', /Serverda xatolik/],

  ])('xato %s: toast (rus/inglizcha emas, o‘zbekcha)', async (status, data, re) => {

    const user = userEvent.setup();

    downloadApi.downloadFile.mockRejectedValue(apiError(status, data));

    renderTab();

    await screen.findByText('@dilnoza');

    await user.click(screen.getByRole('button', { name: 'PDF yuklab olish' }));

    expect(await screen.findByText(/Eksport bajarilmadi/)).toHaveTextContent(re);

    expect(screen.getByRole('button', { name: 'PDF yuklab olish' })).not.toBeDisabled();

  });

});



describe('ResultsTab: a11y', () => {

  it('axe: to‘la jadval + grafik, bo‘sh holat', async () => {

    const { container, unmount } = renderTab();

    await screen.findByRole('figure', { name: /Ball taqsimoti/ });

    let v = await axeViolations(container);

    expect(v, formatViolations(v)).toEqual([]);

    unmount();

    resultsApi.getTestResults.mockResolvedValue(resp([], { count: 0, summary: { attempts: 0, students: 0, avg_percentage: 0, max_percentage: 0, min_percentage: 0, max_score: 10 } }));

    const second = renderTab();

    await screen.findByText('Hali hech kim yechmagan');

    v = await axeViolations(second.container);

    expect(v, formatViolations(v)).toEqual([]);

  });

});

