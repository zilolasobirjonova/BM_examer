import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import * as classesApi from '../../api/classes';
import * as usersApi from '../../api/users';
import ClassesList from './ClassesList';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

vi.mock('../../api/classes', () => ({ listClasses: vi.fn(), createClass: vi.fn(), updateClass: vi.fn(), deleteClass: vi.fn() }));
vi.mock('../../api/users', () => ({ listUsers: vi.fn() }));

const C = (id, name, extra = {}) => ({
  id,
  name,
  description: `${name} tavsifi`,
  owner: 7,
  owner_name: 'Ustoz Birinchi',
  students_count: 10 + id,
  tests_count: id,
  created_at: '2026-02-01T10:00:00Z',
  ...extra,
});
const ROWS = [C(1, '9-A'), C(2, '9-B')];
const lastParams = () => classesApi.listClasses.mock.calls.at(-1)[0];

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const renderList = (mode = 'teacher', route = '/teacher/classes') =>
  renderPage(
    <>
      <ClassesList mode={mode} />
      <Where />
      <Toaster />
    </>,
    { route, user: makeUser(mode, { id: 7 }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.listClasses.mockImplementation(() => Promise.resolve(page(ROWS)));
  usersApi.listUsers.mockResolvedValue(page([{ id: 7, username: 'ustoz', first_name: 'Ustoz', last_name: 'Birinchi' }]));
});

describe('Sinflar ro‘yxati (teacher)', () => {
  it('yuklanish -> jadval: nom, tavsif, o‘quvchilar, testlar, yaratilgan; document.title', async () => {
    const d = deferred();
    classesApi.listClasses.mockReturnValueOnce(d.promise);
    renderList();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page(ROWS));
    const row = await screen.findByRole('row', { name: /9-A/ });
    expect(within(row).getByText('9-A tavsifi')).toBeInTheDocument();
    expect(within(row).getByText('11')).toBeInTheDocument();
    expect(within(row).getByText('01.02.2026')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: '9-A' })).toHaveAttribute('href', '/teacher/classes/1');
    expect(screen.getByRole('heading', { level: 1, name: 'Sinflar' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Sinflar | BM Examer'));
    expect(screen.queryByRole('columnheader', { name: "O'qituvchi" })).not.toBeInTheDocument();
  });

  it('bo‘sh holat: o‘qituvchiga "sinflarni administrator yaratadi" (yaratish tugmasi yo‘q); xato + qayta urinish', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockResolvedValueOnce(page([]));
    const { unmount } = renderList();
    expect(await screen.findByText("Hozircha sinflar yo'q")).toBeInTheDocument();
    expect(screen.getByText(/Sinflarni administrator yaratadi/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /yangi sinf|birinchi sinf/i })).not.toBeInTheDocument();
    unmount();
    classesApi.listClasses.mockRejectedValueOnce(apiError(500, '<html>'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
    await user.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('9-B')).toBeInTheDocument();
  });

  it('qidiruv (debounce), tartib (aria-sort) va sahifalash URL bilan sinxron', async () => {
    const user = userEvent.setup();
    classesApi.listClasses.mockImplementation(() => Promise.resolve(page(ROWS, { count: 45 })));
    renderList('teacher', '/teacher/classes?page=2&ordering=-students_count&search=9');
    await screen.findByText('9-B');
    expect(lastParams()).toEqual({ page: 2, page_size: 20, search: '9', ordering: '-students_count', owner: '' });
    expect(screen.getByRole('columnheader', { name: /O'quvchilar/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('searchbox', { name: 'Sinfni qidirish' })).toHaveValue('9');
    await user.clear(screen.getByRole('searchbox', { name: 'Sinfni qidirish' }));
    await user.type(screen.getByRole('searchbox', { name: 'Sinfni qidirish' }), 'ing');
    await waitFor(() => expect(lastParams().search).toBe('ing'));
    expect(lastParams().page).toBe(1);
    await waitFor(() => expect(screen.getByTestId('where').textContent).toContain('search=ing'));
    await user.click(screen.getByRole('button', { name: 'Sinf' }));
    await waitFor(() => expect(lastParams().ordering).toBe('name'));
  });

  it('yaratish: modal -> POST -> toast va qayta yuklash', async () => {
    const user = userEvent.setup();
    classesApi.createClass.mockResolvedValue(C(3, '9-V'));
    renderList('admin', '/admin/classes');
    await screen.findByText('9-B');
    await user.click(screen.getByRole('button', { name: 'Yangi sinf' }));
    await user.type(screen.getByLabelText(/Sinf nomi/), '9-V');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByText('"9-V" sinfi yaratildi')).toBeInTheDocument();
    await waitFor(() => expect(classesApi.listClasses.mock.calls.length).toBeGreaterThan(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('tahrirlash: modal mavjud qiymatlar bilan, takror nom maydon ostida', async () => {
    const user = userEvent.setup();
    classesApi.updateClass.mockRejectedValue(apiError(400, { name: ['Sizda bu nomli sinf allaqachon mavjud.'] }));
    renderList('admin', '/admin/classes');
    await screen.findByText('9-B');
    await user.click(screen.getByRole('button', { name: 'Tahrirlash: 9-A' }));
    const input = screen.getByLabelText(/Sinf nomi/);
    expect(input).toHaveValue('9-A');
    await user.clear(input);
    await user.type(input, '9-B');
    await user.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText('Sizda bu nomli sinf allaqachon mavjud.')).toBeInTheDocument();
    expect(classesApi.updateClass).toHaveBeenCalledWith(1, { name: '9-B' });
  });

  it('o‘chirish: tasdiq -> DELETE -> toast', async () => {
    const user = userEvent.setup();
    classesApi.deleteClass.mockResolvedValue(undefined);
    renderList('admin', '/admin/classes');
    await screen.findByText('9-B');
    await user.click(screen.getByRole('button', { name: "O'chirish: 9-A" }));
    const dialog = screen.getByRole('dialog', { name: "Sinfni o'chirish" });
    expect(dialog).toHaveTextContent('akkauntlari o\'chmaydi');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(classesApi.deleteClass).toHaveBeenCalledWith(1));
    expect(await screen.findByText('"9-A" sinfi o\'chirildi')).toBeInTheDocument();
  });

  it('409 class_in_use: xabar + maslahat dialog ichida, dialog ochiq qoladi', async () => {
    const user = userEvent.setup();
    classesApi.deleteClass.mockRejectedValue(apiError(409, { detail: "Bu sinf tugallanmagan testning yagona sinfi.", code: 'class_in_use' }));
    renderList('admin', '/admin/classes');
    await screen.findByText('9-B');
    await user.click(screen.getByRole('button', { name: "O'chirish: 9-B" }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('yagona sinfi');
    expect(alert).toHaveTextContent('Kim yecha oladi');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('axe (jadval va modal)', async () => {
    const user = userEvent.setup();
    const { container } = renderList('admin', '/admin/classes');
    await screen.findByText('9-B');
    let v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Yangi sinf' }));
    v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('Sinflar ro‘yxati (admin)', () => {
  it('egasi ustuni, filtr (o‘qituvchilar Select), yaratish va import tugmalari BOR, havolalar /admin/classes', async () => {
    const user = userEvent.setup();
    renderList('admin', '/admin/classes?owner=7');
    await screen.findByText('9-B');
    expect(lastParams()).toMatchObject({ owner: '7' });
    expect(screen.getByRole('columnheader', { name: "O'qituvchi" })).toBeInTheDocument();
    expect(screen.getAllByText('Ustoz Birinchi').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Yangi sinf' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /fayldan yaratish/i })).toBeInTheDocument();
    expect(screen.queryByText('Sinflar va fanlarni faqat administrator boshqaradi.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '9-A' })).toHaveAttribute('href', '/admin/classes/1');
    expect(usersApi.listUsers).toHaveBeenCalledWith({ role: 'teacher', page_size: 200, ordering: 'username' }, expect.any(Object));
    const select = screen.getByLabelText("O'qituvchi bo'yicha");
    await waitFor(() => expect(select).toHaveValue('7'));
    await user.selectOptions(select, '');
    await waitFor(() => expect(lastParams().owner).toBe(''));
    expect(screen.getByTestId('where').textContent).not.toContain('owner');
  });

  it('bo‘sh (filtrsiz) admin matni va axe', async () => {
    classesApi.listClasses.mockResolvedValue(page([]));
    const { container } = renderList('admin', '/admin/classes');
    expect(await screen.findByText("Hozircha sinflar yo'q")).toBeInTheDocument();
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('Avto-guruhlar va faqat o‘qish rejimi', () => {
  const mixed = () =>
    Promise.resolve(page([C(1, '9-A', { can_edit: false }), C(2, '7-sinf', { auto_grade: 7, can_edit: false, owner_name: 'Admin' })]));

  it('o‘qituvchi: HAMMA sinflar, "Avtomatik" belgisi; hech qaysida Tahrirlash/O‘chirish yo‘q; sinf havolasi ishlaydi', async () => {
    classesApi.listClasses.mockImplementation(mixed);
    renderList();
    const auto = await screen.findByRole('row', { name: /7-sinf/ });
    expect(within(auto).getByText('Avtomatik')).toBeInTheDocument();
    expect(within(auto).queryByRole('button', { name: /tahrirlash|o'chirish/i })).toBeNull();
    expect(within(auto).getByRole('link', { name: '7-sinf' })).toHaveAttribute('href', '/teacher/classes/2');
    const own = screen.getByRole('row', { name: /9-A/ });
    expect(within(own).queryByRole('button')).toBeNull();
    expect(within(own).getByRole('link', { name: '9-A' })).toBeInTheDocument();
  });

  it('o‘qituvchi: yozuv tugmalari (yangi sinf, fayldan yaratish) YO‘Q, "faqat administrator boshqaradi" izohi BOR', async () => {
    classesApi.listClasses.mockImplementation(mixed);
    renderList();
    await screen.findByText('7-sinf');
    expect(screen.queryByRole('button', { name: /yangi sinf|fayldan|yaratish/i })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent('Sinflar va fanlarni faqat administrator boshqaradi.');
  });

  it('admin: can_edit=true sinfda Tahrirlash/O‘chirish bor', async () => {
    classesApi.listClasses.mockImplementation(() => Promise.resolve(page([C(1, '9-A', { can_edit: true })])));
    renderList('admin', '/admin/classes');
    const own = await screen.findByRole('row', { name: /9-A/ });
    expect(within(own).getByRole('button', { name: 'Tahrirlash: 9-A' })).toBeInTheDocument();
    expect(within(own).getByRole('button', { name: "O'chirish: 9-A" })).toBeInTheDocument();
  });

  it('axe: o‘qituvchi faqat o‘qish ko‘rinishi', async () => {
    classesApi.listClasses.mockImplementation(mixed);
    const { container } = renderList();
    await screen.findByText('7-sinf');
    const v = await axeViolations(container);
    expect(v, formatViolations(v)).toEqual([]);
  });
});
