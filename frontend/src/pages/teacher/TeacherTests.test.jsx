import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import TeacherTests from './TeacherTests';
import * as testsApi from '../../api/tests';
import * as subjectsApi from '../../api/subjects';
import * as clipboard from '../../utils/clipboard';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/tests', () => ({ listTests: vi.fn(), deleteTest: vi.fn(), duplicateTest: vi.fn() }));
vi.mock('../../api/subjects', () => ({ listSubjects: vi.fn() }));

const teacher = makeUser('teacher', { id: 7, username: 'tch' });
const T = (id, title, extra = {}) => ({
  id,
  title,
  subject: 1,
  subject_name: 'Matematika',
  created_by_name: 'tch',
  test_code: `BM-00000${id}`,
  duration_minutes: 45,
  difficulty: 'medium',
  status: 'draft',
  max_attempts: 1,
  show_results: 'score_only',
  questions_count: 12,
  created_at: '2026-04-01T10:00:00Z',
  ...extra,
});
const ROWS = [T(1, 'Algebra', { difficulty: 'hard', max_attempts: 0, attempts_count: 7 }), T(2, 'Geometriya', { status: 'active', difficulty: 'easy', max_attempts: 3, attempts_count: 0 })];
const lastParams = () => testsApi.listTests.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.clearAllMocks();
  testsApi.listTests.mockImplementation(() => Promise.resolve(page(ROWS)));
  subjectsApi.listSubjects.mockResolvedValue(page([{ id: 1, name: 'Matematika' }, { id: 2, name: 'Fizika' }]));
});

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderList = (route = '/teacher/tests') =>
  renderPage(
    <>
      <Routes>
        <Route path="/teacher/tests" element={<TeacherTests />} />
        <Route path="/teacher/tests/new" element={<Where />} />
        <Route path="/teacher/tests/:id" element={<Where />} />
      </Routes>
      <Toaster />
    </>,
    { route, user: teacher },
  );

describe('TeacherTests: holatlar', () => {
  it('require_fullscreen testda "To‘liq ekran" nishoni bor, boshqasida yo‘q', async () => {
    testsApi.listTests.mockResolvedValue(page([T(1, 'Algebra', { require_fullscreen: true }), T(2, 'Geometriya', { require_fullscreen: false })]));
    renderList();
    const a = await screen.findByRole('row', { name: /Algebra/ });
    expect(within(a).getByText("To'liq ekran")).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Geometriya/ })).queryByText("To'liq ekran")).toBeNull();
  });

  it('yuklanish -> ro‘yxat: nom, kod, fan, status, qiyinlik, davomiylik, savollar, urinishlar (0 = Cheksiz)', async () => {
    const d = deferred();
    testsApi.listTests.mockReturnValueOnce(d.promise);
    renderList();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page(ROWS));
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(within(row).getByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/teacher/tests/1');
    expect(within(row).getByText('BM-000001')).toBeInTheDocument();
    expect(within(row).getByText('Matematika')).toBeInTheDocument();
    expect(within(row).getByText('Qoralama')).toBeInTheDocument();
    expect(within(row).getByText('Qiyin')).toBeInTheDocument();
    expect(within(row).getByText('45 daq')).toBeInTheDocument();
    expect(within(row).getByText('12')).toBeInTheDocument();
    expect(within(row).getByText('Cheksiz')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Geometriya/ })).getByText('Faol')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Yangi test' })).toHaveAttribute('href', '/teacher/tests/new');
    await waitFor(() => expect(document.title).toBe('Testlarim | BM Examer'));
  });

  it('bo‘sh holat: "Yangi test" taklifi; filtr bilan bo‘sh: boshqa matn', async () => {
    testsApi.listTests.mockResolvedValueOnce(page([]));
    const { unmount } = renderList();
    expect(await screen.findByText('Hali test yaratmagansiz')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Yangi test' })).toHaveLength(2);
    unmount();
    testsApi.listTests.mockResolvedValueOnce(page([]));
    renderList('/teacher/tests?status=active');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('xato holati va qayta urinish', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockRejectedValueOnce(apiError(500, '<html>'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Algebra')).toBeInTheDocument();
  });
});

describe('TeacherTests: urinishlar ustunlari', () => {
  it('"Urinish limiti" (max_attempts) va "Topshirilgan" (attempts_count) alohida; topshirilgan son natijalar tabiga havola', async () => {
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(screen.getByRole('columnheader', { name: 'Urinish limiti' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Topshirilgan' })).toBeInTheDocument();
    expect(within(row).getByText('Cheksiz')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: /7 ta topshirilgan urinish/ })).toHaveAttribute('href', '/teacher/tests/1?tab=results');
    const row2 = screen.getByRole('row', { name: /Geometriya/ });
    expect(within(row2).getByText('3')).toBeInTheDocument();
    expect(within(row2).queryByRole('link', { name: /topshirilgan/ })).toBeNull();
  });
});

describe('TeacherTests: filtr, qidiruv, tartib, sahifalash (URL bilan sinxron)', () => {
  it('standart parametrlar', async () => {
    renderList();
    await screen.findByText('Algebra');
    expect(testsApi.listTests.mock.calls[0][0]).toEqual({
      page: 1, page_size: 20, search: '', status: '', subject: '', difficulty: '', access: '', ordering: '-created_at',
    });
  });

  it('URL query -> filtrlar (orqaga/yangilash tiklaydi) va select qiymatlari', async () => {
    renderList('/teacher/tests?status=active&subject=2&difficulty=easy&search=geo&ordering=title&page=2&page_size=10');
    await screen.findByText('Algebra');
    expect(lastParams()).toEqual({ page: 2, page_size: 10, search: 'geo', status: 'active', subject: '2', difficulty: 'easy', access: '', ordering: 'title' });
    expect(screen.getByLabelText('Holat bo\'yicha')).toHaveValue('active');
    expect(screen.getByLabelText("Qiyinlik bo'yicha")).toHaveValue('easy');
    await screen.findByRole('option', { name: 'Fizika' });
    expect(screen.getByLabelText("Fan bo'yicha")).toHaveValue('2');
    expect(screen.getByRole('searchbox', { name: 'Testni qidirish' })).toHaveValue('geo');
  });

  it('filtr o‘zgarishi URL ga yoziladi va 1-sahifaga qaytaradi', async () => {
    const user = userEvent.setup();
    renderList('/teacher/tests?page=3');
    await screen.findByText('Algebra');
    await user.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'Faol');
    await waitFor(() => expect(lastParams()).toMatchObject({ status: 'active', page: 1 }));
    await user.type(screen.getByRole('searchbox', { name: 'Testni qidirish' }), 'BM-0');
    await waitFor(() => expect(lastParams().search).toBe('BM-0'));
    await user.click(screen.getByRole('button', { name: 'Davomiyligi' }));
    await waitFor(() => expect(lastParams().ordering).toBe('duration_minutes'));
  });

  it('sahifalash', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockResolvedValue(page(ROWS, { count: 45 }));
    renderList();
    await screen.findByText('Algebra');
    await user.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(lastParams().page).toBe(2));
  });
});

describe('TeacherTests: tezkor amallar', () => {
  it('qator bosilsa tafsilotga o‘tadi', async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(within(await screen.findByRole('row', { name: /Geometriya/ })).getByText('BM-000002'));
    expect(screen.getByTestId('where')).toHaveTextContent('/teacher/tests/2');
  });

  it('"Ochish" havolasi', async () => {
    renderList();
    const row = await screen.findByRole('row', { name: /Algebra/ });
    expect(within(row).getByRole('link', { name: 'Ochish: Algebra' })).toHaveAttribute('href', '/teacher/tests/1');
  });

  it('kodni nusxalash: copyText(kod) va toast; qator ochilmaydi', async () => {
    const user = userEvent.setup();
    vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderList();
    await user.click(await screen.findByRole('button', { name: 'Test kodini nusxalash: BM-000002' }));
    expect(clipboard.copyText).toHaveBeenCalledWith('BM-000002');
    expect(await screen.findByText('Test kodi nusxalandi: BM-000002')).toBeInTheDocument();
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
    clipboard.copyText.mockRestore();
  });

  it('o‘chirish: tasdiq -> deleteTest -> toast va ro‘yxat yangilanadi', async () => {
    const user = userEvent.setup();
    testsApi.deleteTest.mockResolvedValue();
    renderList();
    await user.click(await screen.findByRole('button', { name: "O'chirish: Algebra" }));
    const dialog = await screen.findByRole('dialog', { name: "Testni o'chirish" });
    expect(dialog).toHaveTextContent('BM-000001');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(testsApi.deleteTest).toHaveBeenCalledWith(1));
    expect(await screen.findByText('"Algebra" testi o\'chirildi')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(testsApi.listTests.mock.calls.length).toBeGreaterThan(1);
  });

  it('409 test_has_attempts: xabar dialog ichida (+ maslahat), dialog ochiq qoladi', async () => {
    const user = userEvent.setup();
    testsApi.deleteTest.mockRejectedValue(apiError(409, { detail: "Bu testda urinishlar mavjud, natijalarni saqlash uchun o'chirib bo'lmaydi.", code: 'test_has_attempts' }));
    renderList();
    await user.click(await screen.findByRole('button', { name: "O'chirish: Geometriya" }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Bu testda urinishlar mavjud');
    expect(alert).toHaveTextContent('yakunlashingiz mumkin');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('oxirgi sahifadagi yagona test o‘chirilsa oldingi sahifaga o‘tadi', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockResolvedValue(page([T(21, 'Oxirgi')], { count: 21 }));
    testsApi.deleteTest.mockResolvedValue();
    renderList('/teacher/tests?page=2');
    await user.click(await screen.findByRole('button', { name: "O'chirish: Oxirgi" }));
    await user.click(await screen.findByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(lastParams().page).toBe(1));
  });
});

describe('TeacherTests: a11y (axe)', () => {
  it('ro‘yxat va o‘chirish dialogi', async () => {
    const user = userEvent.setup();
    const { container } = renderList();
    await screen.findByText('Algebra');
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: "O'chirish: Algebra" }));
    await screen.findByRole('dialog');
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('TeacherTests: kirish (access) — Bosqich 8', () => {
  const CLASS_ROWS = [
    T(1, 'Sinfli', { access: 'classes', assigned_classes_info: [{ id: 1, name: '9-A' }, { id: 2, name: '9-B' }] }),
    T(2, 'Kodli', { access: 'code', assigned_classes_info: [] }),
  ];

  it('"Kirish" ustuni: "Sinflar: 9-A, 9-B" va "Kod bilan"', async () => {
    testsApi.listTests.mockImplementation(() => Promise.resolve(page(CLASS_ROWS)));
    renderList();
    expect(await screen.findByRole('columnheader', { name: 'Kirish' })).toBeInTheDocument();
    expect(within(await screen.findByRole('row', { name: /Sinfli/ })).getByText('Sinflar: 9-A, 9-B')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Kodli/ })).getByText('Kod bilan')).toBeInTheDocument();
  });

  it('filtr access: select -> so‘rov parametri va URL; URL dan tiklanadi', async () => {
    const user = userEvent.setup();
    renderList('/teacher/tests?access=classes');
    await screen.findByText('Algebra');
    expect(lastParams().access).toBe('classes');
    const select = screen.getByLabelText("Kirish turi bo'yicha");
    expect(select).toHaveValue('classes');
    await user.selectOptions(select, 'code');
    await waitFor(() => expect(lastParams().access).toBe('code'));
    await user.selectOptions(select, '');
    await waitFor(() => expect(lastParams().access).toBe(''));
  });
});

describe('TeacherTests: nusxa yaratish (Bosqich 10b)', () => {
  it('"Nusxa" modal ochadi; yuborilgach yangi test sahifasiga o‘tadi', async () => {
    const user = userEvent.setup();
    testsApi.duplicateTest.mockResolvedValue({ id: 99, title: 'Algebra (nusxa)', status: 'draft' });
    renderPage(
      <Routes>
        <Route path="/teacher/tests" element={<TeacherTests />} />
        <Route path="/teacher/tests/:id" element={<p>YANGI NUSXA SAHIFASI</p>} />
      </Routes>,
      { route: '/teacher/tests', user: teacher },
    );
    await user.click(await screen.findByRole('button', { name: 'Nusxa yaratish: Algebra' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test nusxasini yaratish' });
    expect(within(dialog).getByLabelText(/Yangi test nomi/)).toHaveValue('Algebra (nusxa)');
    await user.click(within(dialog).getByRole('button', { name: 'Nusxa yaratish' }));
    expect(testsApi.duplicateTest).toHaveBeenCalledWith(1, { title: 'Algebra (nusxa)' });
    expect(await screen.findByText('YANGI NUSXA SAHIFASI')).toBeInTheDocument();
  });
});
