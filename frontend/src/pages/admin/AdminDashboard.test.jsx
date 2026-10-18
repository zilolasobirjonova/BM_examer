import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminDashboard from './AdminDashboard';
import { Route, Routes, useLocation } from 'react-router-dom';
import * as usersApi from '../../api/users';
import * as resultsApi from '../../api/results';
import { apiError, deferred, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/users', () => ({ getUserStats: vi.fn() }));
vi.mock('../../api/results', () => ({ getResultsStats: vi.fn() }));

const USER_STATS = { total: 10, active: 8, inactive: 2, by_role: { admin: 1, teacher: 3, student: 6 }, new_last_30_days: 4 };
const RESULT_STATS = {
  tests: { total: 5, draft: 1, active: 3, completed: 1 },
  attempts: 20,
  students: 6,
  avg_percentage: 71.456,
  score_distribution: { '0-20': 1, '20-40': 2, '40-60': 3, '60-80': 6, '80-100': 8 },
  per_test: [
    { id: 1, title: 'Algebra', test_code: 'BM-000001', status: 'active', subject: 'Matematika', attempts: 12, avg_percentage: 75.5 },
    { id: 2, title: 'Fizika asoslari', test_code: 'BM-000002', status: 'completed', subject: 'Fizika', attempts: 8, avg_percentage: 60 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  usersApi.getUserStats.mockResolvedValue(USER_STATS);
  resultsApi.getResultsStats.mockResolvedValue(RESULT_STATS);
});

describe('AdminDashboard', () => {
  it('yuklanish: KPI skeleton va grafik skeleton (status e‘loni)', async () => {
    usersApi.getUserStats.mockReturnValue(new Promise(() => {}));
    resultsApi.getResultsStats.mockReturnValue(new Promise(() => {}));
    renderPage(<AdminDashboard />);
    expect(screen.getByRole('heading', { level: 1, name: 'Admin panel' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(5);
    expect(screen.getByRole('region', { name: 'Foydalanuvchilar' })).toHaveAttribute('aria-busy', 'true');
  });

  it('muvaffaqiyat: KPI kartalar (foydalanuvchilar, testlar, urinishlar, o‘rtacha foiz)', async () => {
    renderPage(<AdminDashboard />);
    const users = await screen.findByRole('region', { name: 'Foydalanuvchilar' });
    expect((await within(users).findAllByText('10')).length).toBeGreaterThan(0);
    expect(within(users).getByText('Jami foydalanuvchilar')).toBeInTheDocument();
    expect(within(users).getByText('8')).toBeInTheDocument();
    expect(within(users).getByText('4')).toBeInTheDocument();
    expect(within(users).getByText("so'nggi 30 kun")).toBeInTheDocument();

    const tests = screen.getByRole('region', { name: 'Testlar va natijalar' });
    await within(tests).findByText('20');
    expect(within(tests).getByText('71.5%')).toBeInTheDocument();
    expect(within(tests).getByText('Yakunlangan', { selector: '.stat-card__label' })).toBeInTheDocument();
  });

  it('urinishi yo‘q testlar "0%" bilan chizilmaydi; urinish bo‘lmasa o‘rtacha natija "—"', async () => {
    resultsApi.getResultsStats.mockResolvedValue({
      ...RESULT_STATS,
      attempts: 0,
      students: 0,
      avg_percentage: 0,
      per_test: [{ id: 3, title: 'Yechilmagan test', test_code: 'BM-000003', status: 'active', subject: 'Fizika', attempts: 0, avg_percentage: 0 }],
    });
    renderPage(<AdminDashboard />);
    const tests = await screen.findByRole('region', { name: 'Testlar va natijalar' });
    await within(tests).findByText('O\'rtacha natija');
    expect(within(tests).queryByText('0%')).toBeNull();
    expect(within(tests).getByText('—')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Yechilmagan test: 0%/ })).toBeNull();
  });

  it('grafiklar: har birida aria-label (qiymatlar) va jadval muqobili', async () => {
    renderPage(<AdminDashboard />);
    const roles = await screen.findByRole('figure', { name: /rollar taqsimoti/i });
    expect(within(roles).getByRole('img').getAttribute('aria-label')).toContain("O'quvchi — 6 ta (60%)");

    const statuses = screen.getByRole('figure', { name: /testlar holati/i });
    expect(within(statuses).getByRole('img').getAttribute('aria-label')).toContain('Faol — 3 ta (60%)');

    const dist = screen.getByRole('figure', { name: /ball taqsimoti/i });
    expect(within(dist).getByRole('img').getAttribute('aria-label')).toContain('80-100%: 8');
    await userEvent.click(within(dist).getByRole('button', { name: /jadval/i }));
    expect(within(dist).getByRole('table')).toHaveTextContent('60-80%');

    const perTest = screen.getByRole('figure', { name: /testlar bo'yicha o'rtacha natija/i });
    expect(within(perTest).getByRole('img').getAttribute('aria-label')).toContain('Algebra: 75.5%');
    await userEvent.click(within(perTest).getByRole('button', { name: /jadval/i }));
    expect(within(perTest).getByRole('cell', { name: 'BM-000001' })).toBeInTheDocument();
  });

  it('ma‘lumot yo‘q (hammasi 0): grafiklar o‘rnida chiroyli bo‘sh holat', async () => {
    usersApi.getUserStats.mockResolvedValue({ total: 0, active: 0, inactive: 0, by_role: { admin: 0, teacher: 0, student: 0 }, new_last_30_days: 0 });
    resultsApi.getResultsStats.mockResolvedValue({
      tests: { total: 0, draft: 0, active: 0, completed: 0 },
      attempts: 0,
      students: 0,
      avg_percentage: 0,
      score_distribution: { '0-20': 0, '20-40': 0, '40-60': 0, '60-80': 0, '80-100': 0 },
      per_test: [],
    });
    renderPage(<AdminDashboard />);
    expect(await screen.findByText("Hozircha foydalanuvchilar yo'q")).toBeInTheDocument();
    expect(await screen.findByText("Hozircha testlar yo'q")).toBeInTheDocument();
    expect(screen.getAllByText("Hali tugallangan urinishlar yo'q")).toHaveLength(2);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('bo‘limlar mustaqil: foydalanuvchi statistikasi xatosi test bo‘limini buzmaydi; "Qayta urinish" faqat shu bo‘limni yangilaydi', async () => {
    usersApi.getUserStats.mockRejectedValueOnce(apiError(403, { detail: 'Faqat admin uchun.' }));
    renderPage(<AdminDashboard />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Faqat admin uchun.');
    expect(await screen.findByRole('figure', { name: /testlar holati/i })).toBeInTheDocument();
    await userEvent.click(within(alert).getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByRole('figure', { name: /rollar taqsimoti/i })).toBeInTheDocument();
    expect(usersApi.getUserStats).toHaveBeenCalledTimes(2);
    expect(resultsApi.getResultsStats).toHaveBeenCalledTimes(1);
  });

  it('natijalar statistikasi xatosi (500) o‘z bo‘limida', async () => {
    resultsApi.getResultsStats.mockRejectedValueOnce(apiError(500, '<html>'));
    renderPage(<AdminDashboard />);
    const tests = await screen.findByRole('region', { name: 'Testlar va natijalar' });
    expect(await within(tests).findByRole('alert')).toHaveTextContent('Serverda xatolik');
    expect(await screen.findByRole('figure', { name: /rollar taqsimoti/i })).toBeInTheDocument();
  });

  it('so‘rovlar AbortSignal bilan yuboriladi; unmount da bekor qilinadi', async () => {
    const d = deferred();
    usersApi.getUserStats.mockReturnValue(d.promise);
    const { unmount } = renderPage(<AdminDashboard />);
    const signal = usersApi.getUserStats.mock.calls[0][0].signal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('a11y: axe violation yo‘q (to‘liq ma‘lumot bilan)', async () => {
    renderPage(
      <main>
        <AdminDashboard />
      </main>,
    );
    await screen.findByRole('figure', { name: /testlar bo'yicha o'rtacha natija/i });
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('AdminDashboard: kutilayotgan o‘qituvchi so‘rovlari KPI', () => {
  it('pending_teacher_requests > 0: e‘tiborli karta, havola /admin/users?teacher_request=pending ga olib boradi', async () => {
    usersApi.getUserStats.mockResolvedValue({ ...USER_STATS, pending_teacher_requests: 3 });
    function Where() {
      const l = useLocation();
      return <output data-testid="where">{`${l.pathname}${l.search}`}</output>;
    }
    renderPage(
      <Routes>
        <Route path="/" element={<AdminDashboard />} />
        <Route path="/admin/users" element={<Where />} />
      </Routes>,
    );
    const link = await screen.findByRole('link', { name: /kutilayotgan o'qituvchi so'rovlari/i });
    expect(link).toHaveTextContent('3');
    expect(link).toHaveClass('stat-card--attention');
    expect(link).toHaveAttribute('href', '/admin/users?teacher_request=pending');
    await userEvent.click(link);
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/users?teacher_request=pending');
  });

  it('0 yoki yo‘q bo‘lsa karta ko‘rsatilmaydi', async () => {
    usersApi.getUserStats.mockResolvedValue({ ...USER_STATS, pending_teacher_requests: 0 });
    renderPage(<AdminDashboard />);
    await screen.findByText('Jami foydalanuvchilar');
    expect(screen.queryByRole('link', { name: /so'rovlari/i })).toBeNull();
  });

  it('a11y: e‘tiborli karta bilan axe violation yo‘q', async () => {
    usersApi.getUserStats.mockResolvedValue({ ...USER_STATS, pending_teacher_requests: 2 });
    renderPage(
      <main>
        <AdminDashboard />
      </main>,
    );
    await screen.findByRole('link', { name: /so'rovlari/i });
    const violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
