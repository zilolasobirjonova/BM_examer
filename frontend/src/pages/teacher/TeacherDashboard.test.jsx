import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import TeacherDashboard from './TeacherDashboard';
import * as resultsApi from '../../api/results';
import * as testsApi from '../../api/tests';
import * as classesApi from '../../api/classes';
import * as clipboard from '../../utils/clipboard';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/results', () => ({ getResultsStats: vi.fn() }));
vi.mock('../../api/tests', () => ({ listTests: vi.fn() }));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));

const teacher = makeUser('teacher', { id: 7, first_name: 'Zilola', last_name: 'Karimova' });
const STATS = {
  tests: { total: 4, draft: 1, active: 2, completed: 1 },
  attempts: 6,
  students: 3,
  avg_percentage: 66.666,
  score_distribution: { '0-20': 1, '20-40': 0, '40-60': 1, '60-80': 2, '80-100': 2 },
  per_test: [
    { id: 1, title: 'Algebra', test_code: 'BM-AAA111', status: 'completed', subject: 'Mat', attempts: 4, avg_percentage: 70 },
    { id: 2, title: 'Geometriya', test_code: 'BM-BBB222', status: 'active', subject: 'Mat', attempts: 2, avg_percentage: 60 },
    { id: 3, title: 'Bosh test', test_code: 'BM-CCC333', status: 'draft', subject: 'Mat', attempts: 0, avg_percentage: 0 },
  ],
};
const T = (id, title, extra = {}) => ({ id, title, test_code: `BM-00000${id}`, status: 'active', questions_count: 10, attempts_count: 2, ...extra });
const EMPTY_STATS = { ...STATS, tests: { total: 0, draft: 0, active: 0, completed: 0 }, attempts: 0, students: 0, avg_percentage: 0, score_distribution: {}, per_test: [] };

const renderDash = () =>
  renderPage(
    <>
      <TeacherDashboard />
      <Toaster />
    </>,
    { user: teacher },
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  classesApi.listClasses.mockResolvedValue(page([]));
  resultsApi.getResultsStats.mockResolvedValue(STATS);
  testsApi.listTests.mockResolvedValue(page([T(1, 'Algebra'), T(2, 'Geometriya', { status: 'draft', attempts_count: 0 })]));
});

const kpi = (name) => screen.getByText(name, { selector: '.stat-card__label' }).closest('.stat-card');

describe('TeacherDashboard', () => {
  it('yuklanish: aria-busy, keyin KPI qiymatlari', async () => {
    const d = deferred();
    resultsApi.getResultsStats.mockReturnValueOnce(d.promise);
    renderDash();
    expect(screen.getByRole('heading', { name: "Umumiy ko'rsatkichlar" }).closest('section')).toHaveAttribute('aria-busy', 'true');
    d.resolve(STATS);
    await screen.findByText('Jami testlar');
    expect(kpi('Jami testlar')).toHaveTextContent('4');
    expect(kpi('Qoralama')).toHaveTextContent('1');
    expect(kpi('Faol testlar')).toHaveTextContent('2');
    expect(kpi('Yakunlangan')).toHaveTextContent('1');
    expect(kpi('Urinishlar')).toHaveTextContent('6');
    expect(kpi("O'quvchilar")).toHaveTextContent('3');
    expect(kpi("O'rtacha natija")).toHaveTextContent('66.7%');
    await waitFor(() => expect(document.title).toBe("O'qituvchi paneli | BM Examer"));
  });

  it('urinish yo‘q bo‘lsa o‘rtacha natija "—" va ball taqsimoti bo‘sh holat', async () => {
    resultsApi.getResultsStats.mockResolvedValue({ ...STATS, attempts: 0, students: 0, avg_percentage: 0, score_distribution: {}, per_test: [] });
    renderDash();
    await screen.findByText('Jami testlar');
    expect(kpi("O'rtacha natija")).toHaveTextContent('—');
    expect(screen.getAllByText("Hali tugallangan urinishlar yo'q").length).toBeGreaterThanOrEqual(1);
  });

  it('grafiklar: aria-label da qiymatlar; testlar bo‘yicha faqat urinishi borlar; jadval muqobili', async () => {
    const user = userEvent.setup();
    renderDash();
    await screen.findByText('Jami testlar');
    const donut = screen.getByRole('figure', { name: /testlar holati/i });
    expect(within(donut).getByRole('img').getAttribute('aria-label')).toContain('Faol — 2 ta (50%)');
    const bar = screen.getByRole('figure', { name: /Ball taqsimoti/ });
    expect(within(bar).getByRole('img').getAttribute('aria-label')).toContain('80-100%: 2');
    const perTest = screen.getByRole('figure', { name: /Testlar bo'yicha o'rtacha natija/ });
    const label = within(perTest).getByRole('img').getAttribute('aria-label');
    expect(label).toContain('Algebra: 70%');
    expect(label).toContain('Geometriya: 60%');
    expect(label).not.toContain('Bosh test');
    await user.click(within(perTest).getByRole('button', { name: /jadval/i }));
    expect(within(within(perTest).getByRole('table')).getByRole('cell', { name: 'BM-AAA111' })).toBeInTheDocument();
  });

  it('so‘nggi testlar: nom, kod + nusxalash, holat, natijalar havolasi', async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderDash();
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(testsApi.listTests.mock.calls[0][0]).toEqual({ page_size: 5, ordering: '-created_at' });
    expect(within(row).getByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/teacher/tests/1');
    expect(within(row).getByText('Faol')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Natijalar: Algebra' })).toHaveAttribute('href', '/teacher/tests/1?tab=results');
    await user.click(within(row).getByRole('button', { name: 'Test kodini nusxalash: BM-000001' }));
    expect(copy).toHaveBeenCalledWith('BM-000001');
    expect(within(screen.getByRole('row', { name: /Geometriya/ })).getByText('Qoralama')).toBeInTheDocument();
  });

  it('tezkor amallar: Yangi test va Savol banki', async () => {
    renderDash();
    await screen.findByText('Jami testlar');
    expect(screen.getByRole('link', { name: 'Yangi test' })).toHaveAttribute('href', '/teacher/tests/new');
    expect(screen.getByRole('link', { name: 'Savol banki' })).toHaveAttribute('href', '/teacher/banks');
  });

  it('onboarding: testlar yo‘q (total=0) — KPI/grafiklar o‘rniga yo‘naltiruvchi blok', async () => {
    resultsApi.getResultsStats.mockResolvedValue(EMPTY_STATS);
    testsApi.listTests.mockResolvedValue(page([]));
    renderDash();
    expect(await screen.findByRole('heading', { name: /birinchi testingizni yarating/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Birinchi testni yaratish' })).toHaveAttribute('href', '/teacher/tests/new');
    expect(screen.getByRole('link', { name: 'Savol bankini ochish' })).toHaveAttribute('href', '/teacher/banks');
    expect(screen.queryByText('Jami testlar')).toBeNull();
  });

  it('statistika xatosi: ErrorState + qayta urinish; so‘nggi testlar mustaqil', async () => {
    const user = userEvent.setup();
    resultsApi.getResultsStats.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDash();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    expect(await screen.findByRole('row', { name: /Algebra/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Jami testlar')).toBeInTheDocument();
  });

  it('so‘nggi testlar xatosi alohida ko‘rsatiladi', async () => {
    testsApi.listTests.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDash();
    expect(await screen.findByText('Jami testlar')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
  });

  it('a11y (axe): to‘la holat va onboarding', async () => {
    const { container, unmount } = renderDash();
    await screen.findByRole('row', { name: /Algebra/ });
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    unmount();
    resultsApi.getResultsStats.mockResolvedValue(EMPTY_STATS);
    const second = renderDash();
    await screen.findByRole('heading', { name: /birinchi testingizni/i });
    v = await axeViolations(second.container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TeacherDashboard: sinflar (Bosqich 8)', () => {
  const PER_CLASS = [
    { id: 1, name: '9-A', students: 12, attempts: 5, avg_percentage: 71.46 },
    { id: 2, name: '9-B', students: 10, attempts: 3, avg_percentage: 64 },
  ];

  it('"Sinflar bo‘yicha o‘rtacha" grafigi (per_class) va jadval muqobili', async () => {
    resultsApi.getResultsStats.mockResolvedValue({ ...STATS, per_class: PER_CLASS });
    const user = userEvent.setup();
    renderDash();
    const fig = (await screen.findByText("Sinflar bo'yicha o'rtacha")).closest('figure');
    expect(within(fig).getByRole('img')).toHaveAccessibleName(/9-A: 71.5%/);
    await user.click(within(fig).getByRole('button', { name: /Jadval ko'rinishi/ }));
    expect(within(within(fig).getByRole('table')).getByText('9-B')).toBeInTheDocument();
  });

  it('per_class bo‘sh yoki yo‘q: grafik chizilmaydi', async () => {
    resultsApi.getResultsStats.mockResolvedValue({ ...STATS, per_class: [] });
    renderDash();
    await screen.findByText('Jami testlar');
    expect(screen.queryByText("Sinflar bo'yicha o'rtacha")).not.toBeInTheDocument();
  });

  it('"Sinflar" tezkor havolasi sarlavhada', async () => {
    renderDash();
    await screen.findByText('Jami testlar');
    expect(screen.getByRole('link', { name: 'Sinflar' })).toHaveAttribute('href', '/teacher/classes');
  });

  it('axe (per_class bilan)', async () => {
    resultsApi.getResultsStats.mockResolvedValue({ ...STATS, per_class: PER_CLASS });
    const { container } = renderDash();
    await screen.findByText("Sinflar bo'yicha o'rtacha");
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TeacherDashboard: boshlash ro‘yxati (Bosqich 10b)', () => {
  it('sinflar yo‘q, faol test yo‘q: karta ustida, KPI ham ko‘rinadi; qadamlar holati ma‘lumotdan', async () => {
    classesApi.listClasses.mockResolvedValue(page([]));
    resultsApi.getResultsStats.mockResolvedValue({ ...STATS, tests: { total: 1, draft: 1, active: 0, completed: 0 } });
    renderDash();
    expect(await screen.findByRole('progressbar', { name: /boshlash ro'yxati/i })).toHaveAttribute('aria-valuenow', '1'); // faqat "Test yarating"
    expect(screen.getByText('Jami testlar')).toBeInTheDocument();
  });

  it('hammasi bajarilsa karta yo‘q', async () => {
    classesApi.listClasses.mockResolvedValue(page([{ id: 1, name: '9-A', students_count: 5 }]));
    renderDash();
    await screen.findByText('Jami testlar');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('"Yopish" kartani yashiradi; sinflar so‘rovi xato bo‘lsa ham dashboard ishlaydi', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockRejectedValue(apiError(500, '<html>'));
    renderDash();
    await user.click(await screen.findByRole('button', { name: /yopish/i }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Jami testlar')).toBeInTheDocument();
  });
});
