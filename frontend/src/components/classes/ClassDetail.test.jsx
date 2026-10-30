import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import * as classesApi from '../../api/classes';
import * as testsApi from '../../api/tests';
import ClassDetail from './ClassDetail';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/classes', () => ({
  getClass: vi.fn(),
  deleteClass: vi.fn(),
  updateClass: vi.fn(),
  listStudents: vi.fn(),
  addStudents: vi.fn(),
  removeStudent: vi.fn(),
  removeStudents: vi.fn(),
}));
vi.mock('../../api/tests', () => ({ listTests: vi.fn() }));

const CLASS = { id: 4, name: '9-A', description: 'Matematika sinfi', owner: 7, owner_name: 'Ustoz Birinchi', students_count: 3, tests_count: 1, created_at: '2026-02-01T10:00:00Z' };
const S = (id, username, extra = {}) => ({ id, username, full_name: `Ism ${username}`, joined_at: '2026-02-02T10:00:00Z', last_login: null, ...extra });
const STUDENTS = [S(11, 'ali'), S(12, 'vali', { last_login: '2026-03-01T08:30:00Z' }), S(13, 'soli')];
const TESTS = [
  { id: 20, title: 'Algebra', test_code: 'BM-AAA111', status: 'active', assigned_classes_info: [{ id: 4, name: '9-A' }] },
  { id: 21, title: 'Geometriya', test_code: 'BM-BBB222', status: 'draft', assigned_classes_info: [{ id: 5, name: '9-B' }] },
];
const lastStudentParams = () => classesApi.listStudents.mock.calls.at(-1)[1];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderDetail = (mode = 'teacher', route = '/teacher/classes/4') =>
  renderPage(
    <>
      <ClassDetail mode={mode} />
      <Where />
      <Toaster />
    </>,
    { route, path: mode === 'admin' ? '/admin/classes/:id' : '/teacher/classes/:id', user: makeUser(mode, { id: 7 }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.getClass.mockResolvedValue(CLASS);
  classesApi.listStudents.mockImplementation(() => Promise.resolve(page(STUDENTS)));
  testsApi.listTests.mockResolvedValue(page(TESTS));
});

describe('Sinf tafsiloti: sarlavha va a‘zolar', () => {
  it('sarlavha (nom, tavsif, sonlar), a‘zolar jadvali: ism, @login, qo‘shilgan, oxirgi kirish', async () => {
    renderDetail();
    expect(await screen.findByRole('heading', { level: 1, name: '9-A' })).toBeInTheDocument();
    expect(screen.getByText('Matematika sinfi')).toBeInTheDocument();
    expect(screen.getByText("3 ta o'quvchi")).toBeInTheDocument();
    expect(screen.getByText('1 ta test')).toBeInTheDocument();
    const row = await screen.findByRole('row', { name: /Ism vali/ });
    expect(within(row).getByText('@vali')).toBeInTheDocument();
    expect(within(row).getByText('02.02.2026')).toBeInTheDocument();
    expect(within(row).getByText('01.03.2026 13:30')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Ism ali/ })).getByText('Hali kirmagan')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('9-A — sinf | BM Examer'));
    expect(lastStudentParams()).toEqual({ page: 1, page_size: 20, search: '', ordering: 'username' });
  });

  it('qidiruv, tartib va sahifalash parametrlari (URL bilan)', async () => {
    const user = userEvent.setup();
    classesApi.listStudents.mockImplementation(() => Promise.resolve(page(STUDENTS, { count: 130 })));
    renderDetail('teacher', '/teacher/classes/4?page=3&search=ab');
    await screen.findByText('Ism ali');
    expect(lastStudentParams()).toEqual({ page: 3, page_size: 20, search: 'ab', ordering: 'username' });
    expect(screen.getByRole('navigation', { name: "O'quvchilar sahifalash" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Qo'shilgan" }));
    await waitFor(() => expect(lastStudentParams().ordering).toBe('joined_at'));
    expect(lastStudentParams().page).toBe(1);
    await user.clear(screen.getByRole('searchbox', { name: "O'quvchini qidirish" }));
    await user.type(screen.getByRole('searchbox', { name: "O'quvchini qidirish" }), 'xyz');
    await waitFor(() => expect(lastStudentParams().search).toBe('xyz'));
  });

  it('a‘zo yo‘q: bo‘sh holat va "O‘quvchi qo‘shish"; qidiruvda — "Hech narsa topilmadi"', async () => {
    classesApi.listStudents.mockResolvedValue(page([]));
    const { unmount } = renderDetail('admin', '/admin/classes/4');
    expect(await screen.findByText("Bu sinfda hali o'quvchilar yo'q")).toBeInTheDocument();
    unmount();
    renderDetail('teacher', '/teacher/classes/4?search=q');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('404: mavjud bo‘lmagan sinf — "Sinf topilmadi" (qayta urinishsiz); noto‘g‘ri id — so‘rovsiz', async () => {
    classesApi.getClass.mockRejectedValue(apiError(404, { detail: 'Topilmadi.' }));
    const { unmount } = renderDetail();
    expect(await screen.findByText('Sinf topilmadi')).toBeInTheDocument();
    expect(screen.getByText('Bunday sinf mavjud emas.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /qayta urinish/i })).not.toBeInTheDocument();
    unmount();
    vi.clearAllMocks();
    renderDetail('teacher', '/teacher/classes/abc');
    expect(await screen.findByText('Sinf topilmadi')).toBeInTheDocument();
    expect(classesApi.getClass).not.toHaveBeenCalled();
    expect(classesApi.listStudents).not.toHaveBeenCalled();
  });

  it('a‘zolar xatosi: alert + qayta urinish', async () => {
    const user = userEvent.setup();
    classesApi.listStudents.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    expect(await screen.findByText(/Serverda xatolik/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('Ism ali')).toBeInTheDocument();
  });
});

describe('Sinf tafsiloti: olib tashlash', () => {
  it('bitta o‘quvchi: ConfirmModal (oqibat matni) -> DELETE -> toast, ro‘yxat yangilanadi', async () => {
    const user = userEvent.setup();
    classesApi.removeStudent.mockResolvedValue(undefined);
    renderDetail('admin', '/admin/classes/4');
    await user.click(await screen.findByRole('button', { name: 'Sinfdan olib tashlash: Ism ali' }));
    const dialog = screen.getByRole('dialog', { name: "O'quvchini sinfdan olib tashlash" });
    expect(dialog).toHaveTextContent('ochiq) urinishi davom etadi');
    const before = classesApi.listStudents.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: 'Ha, olib tashlash' }));
    await waitFor(() => expect(classesApi.removeStudent).toHaveBeenCalledWith('4', 11));
    expect(await screen.findByText('Ism ali sinfdan olib tashlandi')).toBeInTheDocument();
    await waitFor(() => expect(classesApi.listStudents.mock.calls.length).toBeGreaterThan(before));
    expect(classesApi.getClass.mock.calls.length).toBeGreaterThan(1); // sonlar yangilanadi
  });

  it('ommaviy: checkbox tanlash, sahifadagi hammasini tanlash, POST remove, tanlov tozalanadi', async () => {
    const user = userEvent.setup();
    classesApi.removeStudents.mockResolvedValue({ removed: 2 });
    renderDetail('admin', '/admin/classes/4');
    await screen.findByText('Ism ali');
    expect(screen.queryByRole('region', { name: "Tanlangan o'quvchilar" })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Tanlash: Ism ali (@ali)' }));
    await user.click(screen.getByRole('checkbox', { name: 'Tanlash: Ism soli (@soli)' }));
    const bar = screen.getByRole('region', { name: "Tanlangan o'quvchilar" });
    expect(bar).toHaveTextContent("2 ta o'quvchi tanlandi");
    await user.click(within(bar).getByRole('button', { name: 'Tanlanganlarni olib tashlash' }));
    const dialog = screen.getByRole('dialog', { name: "Tanlangan o'quvchilarni olib tashlash" });
    await user.click(within(dialog).getByRole('button', { name: 'Ha, olib tashlash' }));
    await waitFor(() => expect(classesApi.removeStudents).toHaveBeenCalledWith('4', [11, 13]));
    expect(await screen.findByText("2 ta o'quvchi sinfdan olib tashlandi")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('region', { name: "Tanlangan o'quvchilar" })).not.toBeInTheDocument());
  });

  it('"hammasini tanlash" va "tanlovni bekor qilish"', async () => {
    const user = userEvent.setup();
    renderDetail('admin', '/admin/classes/4');
    await screen.findByText('Ism ali');
    const all = screen.getByRole('checkbox', { name: "Sahifadagi barcha o'quvchilarni tanlash" });
    await user.click(all);
    expect(screen.getByText("3 ta o'quvchi tanlandi")).toBeInTheDocument();
    expect(all).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Tanlovni bekor qilish' }));
    expect(screen.queryByText("3 ta o'quvchi tanlandi")).not.toBeInTheDocument();
  });

  it('olib tashlash xatosi dialog ichida', async () => {
    const user = userEvent.setup();
    classesApi.removeStudent.mockRejectedValue(apiError(404, { detail: "O'quvchi bu sinfda yo'q." }));
    renderDetail('admin', '/admin/classes/4');
    await user.click(await screen.findByRole('button', { name: 'Sinfdan olib tashlash: Ism ali' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, olib tashlash' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent("O'quvchi bu sinfda yo'q.");
  });
});

describe('Sinf tafsiloti: qo‘shish, tahrirlash, o‘chirish', () => {
  it('"O‘quvchi qo‘shish" -> natija paneli; jadval va sonlar yangilanadi', async () => {
    const user = userEvent.setup();
    classesApi.addStudents.mockResolvedValue({ added: 1, already_members: 0, not_found: ['yoq'], not_found_ids: [], not_students: [] });
    renderDetail('admin', '/admin/classes/4');
    await screen.findByText('Ism ali');
    const before = classesApi.listStudents.mock.calls.length;
    await user.click(screen.getAllByRole('button', { name: "O'quvchi qo'shish" })[0]);
    await user.type(screen.getByLabelText(/O'quvchilar logini/), 'yangi yoq');
    await user.click(screen.getByRole('button', { name: "Qo'shish" }));
    expect(await screen.findByText("1 ta o'quvchi qo'shildi")).toBeInTheDocument();
    expect(screen.getByText('yoq')).toBeInTheDocument();
    await waitFor(() => expect(classesApi.listStudents.mock.calls.length).toBeGreaterThan(before));
  });

  it('tahrirlash va o‘chirish: 409 class_in_use dialog ichida; muvaffaqiyatda ro‘yxatga qaytadi', async () => {
    const user = userEvent.setup();
    classesApi.updateClass.mockResolvedValue({ ...CLASS, name: '9-AA' });
    renderDetail('admin', '/admin/classes/4');
    await screen.findByText('Ism ali');
    await user.click(screen.getByRole('button', { name: 'Tahrirlash' }));
    const input = screen.getByLabelText(/Sinf nomi/);
    await user.clear(input);
    await user.type(input, '9-AA');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('"9-AA" saqlandi')).toBeInTheDocument();

    classesApi.deleteClass.mockRejectedValueOnce(apiError(409, { detail: 'Yagona sinf.', code: 'class_in_use' }));
    await user.click(screen.getByRole('button', { name: "O'chirish" }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: "Ha, o'chirish" }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Yagona sinf.');
    classesApi.deleteClass.mockResolvedValueOnce(undefined);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: "Ha, o'chirish" }));
    expect(classesApi.deleteClass).toHaveBeenCalledTimes(2);
    // muvaffaqiyatda /teacher/classes ga o'tiladi (bu marshrutda sahifa yo'q) -> sarlavha yo'qoladi
    await waitFor(() => expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument());
  });
});

describe('Sinf tafsiloti: tayinlangan testlar', () => {
  it('faqat shu sinfga tayinlangan testlar (mijoz filtri); havola va sinf bo‘yicha natijalar', async () => {
    renderDetail();
    const section = (await screen.findByRole('heading', { name: 'Tayinlangan testlar' })).closest('section');
    expect(await within(section).findByText('Algebra')).toBeInTheDocument();
    expect(within(section).queryByText('Geometriya')).not.toBeInTheDocument();
    expect(testsApi.listTests).toHaveBeenCalledWith({ access: 'classes', page_size: 100, ordering: '-created_at' }, expect.any(Object));
    expect(within(section).getByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/teacher/tests/20');
    expect(within(section).getByRole('link', { name: "Natijalar (shu sinf bo'yicha): Algebra" })).toHaveAttribute('href', '/teacher/tests/20?tab=results&class=4');
    expect(within(section).getByText('BM-AAA111')).toBeInTheDocument();
  });

  it('tayinlanmagan: bo‘sh holat; 100 dan ko‘p test — cheklov izohi; xato — qayta urinish', async () => {
    const user = userEvent.setup();
    testsApi.listTests.mockResolvedValueOnce(page([]));
    const { unmount } = renderDetail();
    expect(await screen.findByText('Bu sinfga hali test tayinlanmagan')).toBeInTheDocument();
    unmount();
    testsApi.listTests.mockResolvedValueOnce(page(TESTS, { count: 150 }));
    const second = renderDetail();
    expect(await screen.findByText(/dastlabki 100 ta/)).toBeInTheDocument();
    second.unmount();
    testsApi.listTests.mockRejectedValueOnce(apiError(500, '<html>'));
    renderDetail();
    const retry = await screen.findAllByRole('button', { name: /qayta urinish/i });
    await user.click(retry[0]);
    expect(await screen.findByRole('link', { name: 'Algebra' })).toBeInTheDocument();
  });
});

describe('Sinf tafsiloti (o‘qituvchi): faqat o‘qish', () => {
  it('a‘zolar va testlar ko‘rinadi; tahrirlash/o‘chirish/qo‘shish/fayldan/parol/olib tashlash YO‘Q; izoh BOR', async () => {
    renderDetail('teacher', '/teacher/classes/4');
    expect(await screen.findByRole('heading', { level: 1, name: '9-A' })).toBeInTheDocument();
    await screen.findByText('Ism ali');
    for (const name of [/^tahrirlash$/i, /^o'chirish$/i, /o'quvchi qo'shish/i, /fayldan qo'shish/i, /parolni tiklash/i, /sinfdan olib tashlash/i]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(within(screen.getAllByRole('table')[0]).queryByRole('checkbox')).toBeNull(); // a'zolar jadvalida tanlash yo'q
    expect(screen.getByRole('note')).toHaveTextContent('Sinflar va fanlarni faqat administrator boshqaradi.');
    // jamlama jadvali va testlar bo'limi o'qituvchiga saqlanadi
    expect(screen.getByRole('heading', { name: 'Tayinlangan testlar' })).toBeInTheDocument();
  });

  it('boshqa o‘qituvchining sinfi ham ochiladi (can_edit=false)', async () => {
    classesApi.getClass.mockResolvedValue({ ...CLASS, can_edit: false, owner_name: 'Boshqa ustoz' });
    renderDetail('teacher', '/teacher/classes/4');
    expect(await screen.findByRole('heading', { level: 1, name: '9-A' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^tahrirlash$/i })).toBeNull();
  });
});

describe('Sinf tafsiloti (admin)', () => {
  it('egasi ko‘rinadi, havolalar /admin/tests, sinf bo‘yicha natijalar havolasi yo‘q; boshqaruv mavjud', async () => {
    renderDetail('admin', '/admin/classes/4');
    expect(await screen.findByText("O'qituvchi: Ustoz Birinchi")).toBeInTheDocument();
    const section = screen.getByRole('heading', { name: 'Tayinlangan testlar' }).closest('section');
    expect(await within(section).findByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/admin/tests/20');
    expect(within(section).queryByRole('link', { name: /Natijalar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sinflar' })).toHaveAttribute('href', '/admin/classes');
    expect(screen.getByRole('button', { name: 'Tahrirlash' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Yangi test' })).not.toBeInTheDocument();
  });
});

describe('Sinf tafsiloti: a11y', () => {
  it('axe (sahifa, tanlov paneli va ConfirmModal)', async () => {
    const user = userEvent.setup();
    const { container } = renderDetail('admin', '/admin/classes/4');
    await screen.findByText('Ism ali');
    await screen.findByRole('link', { name: 'Algebra' });
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('checkbox', { name: 'Tanlash: Ism ali (@ali)' }));
    await user.click(screen.getByRole('button', { name: 'Sinfdan olib tashlash: Ism vali' }));
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
