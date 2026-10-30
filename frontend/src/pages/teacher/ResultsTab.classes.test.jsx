import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import ResultsTab from './ResultsTab';
import * as resultsApi from '../../api/results';
import * as downloadApi from '../../api/download';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getTestResults: vi.fn(), resultsExportUrl: (id) => `/results/test/${id}/export/` }));
vi.mock('../../api/download', () => ({ downloadFile: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));

const teacher = makeUser('teacher', { id: 7 });
const TEST = { id: 5, title: 'Algebra', test_code: 'BM-AAA111', status: 'active' };
const A = (id, rank, name, username, pct) => ({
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
});
const ROWS = [A(1, 1, 'Dilnoza', 'dilnoza', 90), A(2, 2, 'Aziz', 'aziz', 60)];
const SUMMARY = { attempts: 2, students: 2, avg_percentage: 75, max_percentage: 90, min_percentage: 60, max_score: 10 };
const BY_CLASS = [
  { class_id: 1, name: '9-A', students: 12, attempts: 5, avg_percentage: 71.46, max_percentage: 95 },
  { class_id: 2, name: '9-B', students: 10, attempts: 3, avg_percentage: 64, max_percentage: 80 },
];
const resp = (extra = {}) => ({ count: 2, next: null, previous: null, results: ROWS, test: { id: 5 }, summary: SUMMARY, by_class: BY_CLASS, ...extra });
const mainCalls = () => resultsApi.getTestResults.mock.calls.filter((c) => c[1].page_size !== 200);
const lastMain = () => mainCalls().at(-1)[1];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderTab = (route = '/teacher/tests/5?tab=results') =>
  renderPage(
    <>
      <ResultsTab test={TEST} />
      <Where />
      <Toaster />
    </>,
    { route, user: teacher },
  );

beforeEach(() => {
  vi.clearAllMocks();
  resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp()));
  classesApi.listClasses.mockResolvedValue(page([{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }]));
});

describe('ResultsTab: sinf filtri', () => {
  it('o‘qituvchiga HAMMA sinflar (boshqaning va avto-guruh, can_edit=false) filtrda ko‘rinadi', async () => {
    classesApi.listClasses.mockResolvedValue(
      page([{ id: 1, name: '9-A', can_edit: false }, { id: 8, name: '8-sinf', auto_grade: 8, can_edit: false }]),
    );
    renderTab();
    await screen.findByText('Dilnoza');
    const select = await screen.findByLabelText("Sinf bo'yicha");
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Hamma sinflar', '9-A', '8-sinf']));
  });

  it('Select "Hamma sinflar" + sinflar; tanlash URL ?class= va so‘rov parametrini o‘zgartiradi, 1-sahifaga qaytadi', async () => {
    const user = userEvent.setup();
    renderTab('/teacher/tests/5?tab=results&page=2');
    await screen.findByText('Dilnoza');
    const select = await screen.findByLabelText("Sinf bo'yicha");
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Hamma sinflar', '9-A', '9-B']));
    expect(lastMain()).toMatchObject({ page: 2 });
    expect(lastMain().class).toBeUndefined();
    await user.selectOptions(select, '9-B');
    await waitFor(() => expect(lastMain()).toMatchObject({ class: '2', page: 1 }));
    expect(screen.getByTestId('where').textContent).toContain('class=2');
    await user.selectOptions(select, 'Hamma sinflar');
    await waitFor(() => expect(lastMain().class).toBeUndefined());
    expect(screen.getByTestId('where').textContent).not.toContain('class=');
  });

  it('URL dagi ?class= tiklanadi; ball taqsimoti so‘rovi ham sinf bilan', async () => {
    renderTab('/teacher/tests/5?tab=results&class=2');
    await screen.findByText('Dilnoza');
    await waitFor(() => expect(screen.getByLabelText("Sinf bo'yicha")).toHaveValue('2'));
    await waitFor(() => expect(resultsApi.getTestResults.mock.calls.some((c) => c[1].page_size === 200 && c[1].class === '2')).toBe(true));
    expect(screen.getByText(/O'rin \(#\) butun reyting bo'yicha/)).toBeInTheDocument();
  });

  it('sinf filtri bilan natija yo‘q: "Hali hech kim yechmagan" ko‘rsatilmaydi (jadval bo‘sh holati)', async () => {
    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp({ count: 0, results: [], summary: { ...SUMMARY, attempts: 0, students: 0 } })));
    renderTab('/teacher/tests/5?tab=results&class=2');
    expect(await screen.findByText("Natijalar yo'q")).toBeInTheDocument();
    expect(screen.queryByText('Hali hech kim yechmagan')).not.toBeInTheDocument();
  });

  it('invalid_class (400): xabar + "Filtrni tozalash" classni olib tashlaydi', async () => {
    const user = userEvent.setup();
    resultsApi.getTestResults.mockImplementation((id, p) =>
      p.class ? Promise.reject(apiError(400, { detail: "Bunday sinf topilmadi yoki u sizga tegishli emas.", code: 'invalid_class' })) : Promise.resolve(resp()),
    );
    renderTab('/teacher/tests/5?tab=results&class=999');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sinf filtri yaroqsiz');
    expect(alert).toHaveTextContent('Bunday sinf topilmadi');
    await user.click(within(alert).getByRole('button', { name: 'Filtrni tozalash' }));
    expect(await screen.findByText('Dilnoza')).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).not.toContain('class=');
  });

  it('eksport joriy sinf filtri bilan', async () => {
    const user = userEvent.setup();
    downloadApi.downloadFile.mockResolvedValue('res.pdf');
    renderTab('/teacher/tests/5?tab=results&class=1');
    await screen.findByText('Dilnoza');
    await user.click(screen.getByRole('button', { name: 'PDF yuklab olish' }));
    await waitFor(() => expect(downloadApi.downloadFile).toHaveBeenCalled());
    expect(downloadApi.downloadFile.mock.calls[0][0]).toBe('/results/test/5/export/');
    expect(downloadApi.downloadFile.mock.calls[0][1].params).toEqual({ format: 'pdf', class: '1' });
    expect(screen.getByText(/tanlangan sinf filtri bilan/)).toBeInTheDocument();
  });

  it('sinf filtrisiz eksport: class yuborilmaydi', async () => {
    const user = userEvent.setup();
    downloadApi.downloadFile.mockResolvedValue('res.xlsx');
    renderTab();
    await screen.findByText('Dilnoza');
    await user.click(screen.getByRole('button', { name: 'Excel yuklab olish' }));
    await waitFor(() => expect(downloadApi.downloadFile).toHaveBeenCalled());
    expect(downloadApi.downloadFile.mock.calls[0][1].params).toEqual({ format: 'xlsx', class: undefined });
  });
});

describe('ResultsTab: by_class', () => {
  it('2+ sinf: grafik (jadval muqobili bilan) va qiymatlar', async () => {
    renderTab();
    const fig = (await screen.findByText("Sinflar bo'yicha o'rtacha natija")).closest('figure');
    expect(fig).toBeTruthy();
    expect(within(fig).getByRole('img')).toHaveAccessibleName(/9-A: 71.5%/);
    await userEvent.setup().click(within(fig).getByRole('button', { name: /Jadval ko'rinishi/ }));
    const table = within(fig).getByRole('table');
    expect(within(table).getByText('9-A')).toBeInTheDocument();
    expect(within(table).getByText('95%')).toBeInTheDocument();
  });

  it('1 sinf: ixcham jadval (grafiksiz)', async () => {
    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp({ by_class: [BY_CLASS[0]] })));
    renderTab();
    const table = await screen.findByRole('table', { name: "Sinf bo'yicha natija" });
    expect(within(table).getByText('9-A')).toBeInTheDocument();
    expect(within(table).getByText('71.5%')).toBeInTheDocument();
    expect(screen.queryByText("Sinflar bo'yicha o'rtacha natija")).not.toBeInTheDocument();
  });

  it('by_class bo‘sh/yo‘q: bo‘lim chizilmaydi; sinflari bo‘lmasa Select ham yo‘q', async () => {
    resultsApi.getTestResults.mockImplementation(() => Promise.resolve(resp({ by_class: [] })));
    classesApi.listClasses.mockResolvedValue(page([]));
    renderTab();
    await screen.findByText('Dilnoza');
    expect(screen.queryByLabelText("Sinf bo'yicha")).not.toBeInTheDocument();
    expect(screen.queryByText(/Sinflar bo'yicha/)).not.toBeInTheDocument();
  });

  it('axe', async () => {
    const { container } = renderTab('/teacher/tests/5?tab=results&class=1');
    await screen.findByText('Dilnoza');
    await screen.findByText("Sinflar bo'yicha o'rtacha natija");
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
