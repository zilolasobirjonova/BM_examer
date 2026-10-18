import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AdminUsers from './AdminUsers';
import * as usersApi from '../../api/users';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../api/users', () => ({
  listUsers: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getUserStats: vi.fn(),
  approveTeacher: vi.fn(),
  rejectTeacher: vi.fn(),
}));

const U = (id, username, role, extra = {}) => ({
  id,
  username,
  email: `${username}@x.uz`,
  first_name: username.toUpperCase(),
  last_name: 'Test',
  role,
  teacher_request: '',
  phone: '',
  avatar: null,
  is_active: true,
  created_at: '2026-03-01T10:00:00Z',
  last_login: null,
  ...extra,
});
const ROWS = [
  U(1, 'adm', 'admin'),
  U(2, 'ali', 'student', { teacher_request: 'pending' }),
  U(3, 'bob', 'student', { teacher_request: 'rejected' }),
  U(4, 'cat', 'teacher'),
];

const lastParams = () => usersApi.listUsers.mock.calls.at(-1)[0];

function Probe() {
  const loc = useLocation();
  const nav = useNavigate();
  return (
    <>
      <output data-testid="loc">{`${loc.pathname}${loc.search}`}</output>
      <button type="button" onClick={() => nav(-1)}>
        orqaga
      </button>
      <button type="button" onClick={() => nav(1)}>
        oldinga
      </button>
    </>
  );
}
const renderUsers = (route = '/admin/users') =>
  renderPage(
    <>
      <AdminUsers />
      <Probe />
    </>,
    { route },
  );
const loc = () => screen.getByTestId('loc').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  usersApi.listUsers.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('AdminUsers: o‘qituvchi so‘rovlari', () => {
  it('jadvalda pending/rejected badge; tasdiqlash/rad etish tugmalari FAQAT pending qatorda', async () => {
    renderUsers();
    const table = await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    const ali = within(table).getByRole('row', { name: /@ali/ });
    expect(within(ali).getByText("So'rov: kutilmoqda")).toBeInTheDocument();
    expect(within(ali).getByRole('button', { name: 'Tasdiqlash: @ali' })).toBeInTheDocument();
    expect(within(ali).getByRole('button', { name: 'Rad etish: @ali' })).toBeInTheDocument();
    const bob = within(table).getByRole('row', { name: /@bob/ });
    expect(within(bob).getByText("So'rov: rad etilgan")).toBeInTheDocument();
    expect(within(bob).queryByRole('button', { name: /tasdiqlash/i })).toBeNull();
    expect(within(table).getByRole('row', { name: /@cat/ })).not.toHaveTextContent("So'rov:");
  });

  it('filtr "O‘qituvchi so‘rovlari" teacher_request=pending yuboradi va URL ga yoziladi', async () => {
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.selectOptions(screen.getByLabelText("O'qituvchi so'rovi bo'yicha"), 'pending');
    await waitFor(() => expect(lastParams().teacher_request).toBe('pending'));
    expect(loc()).toBe('/admin/users?teacher_request=pending');
  });

  it('tasdiqlash: ConfirmModal -> approveTeacher(id) -> toast va ro‘yxat qayta yuklanadi', async () => {
    usersApi.approveTeacher.mockResolvedValue(U(2, 'ali', 'teacher'));
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tasdiqlash: @ali' }));
    const dialog = screen.getByRole('dialog', { name: "O'qituvchi so'rovini tasdiqlash" });
    expect(dialog).toHaveTextContent(/o'qituvchi roliga o'tkaziladi/i);
    expect(usersApi.approveTeacher).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ha, tasdiqlash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(usersApi.approveTeacher).toHaveBeenCalledWith(2);
    expect(usersApi.listUsers).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith("@ali o'qituvchi bo'ldi");
  });

  it('rad etish: rejectTeacher(id); bekor qilinsa chaqirilmaydi', async () => {
    usersApi.rejectTeacher.mockResolvedValue(U(2, 'ali', 'student', { teacher_request: 'rejected' }));
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Rad etish: @ali' }));
    await userEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(usersApi.rejectTeacher).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Rad etish: @ali' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, rad etish' }));
    await waitFor(() => expect(usersApi.rejectTeacher).toHaveBeenCalledWith(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith("@ali so'rovi rad etildi");
  });

  it('409 no_pending_request: xabar + yo‘l-yo‘riq dialogda, dialog ochiq, ro‘yxat yangilanadi', async () => {
    usersApi.approveTeacher.mockRejectedValue(
      apiError(409, { detail: "Bu foydalanuvchida kutilayotgan o'qituvchi so'rovi yo'q.", code: 'no_pending_request' }),
    );
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tasdiqlash: @ali' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ha, tasdiqlash' }));
    const alert = await within(screen.getByRole('dialog')).findByRole('alert');
    expect(alert).toHaveTextContent("kutilayotgan o'qituvchi so'rovi yo'q");
    expect(alert).toHaveTextContent(/ro'yxatni yangilang/i);
    await waitFor(() => expect(usersApi.listUsers).toHaveBeenCalledTimes(2));
  });

  it('tahrirlash modalida teacher_request ko‘rsatiladi (faqat ko‘rish: payload ga kirmaydi)', async () => {
    usersApi.updateUser.mockResolvedValue(ROWS[1]);
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent("So'rov holati:");
    expect(dialog).toHaveTextContent("So'rov: kutilmoqda");
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalled());
    expect(usersApi.updateUser.mock.calls[0][1]).not.toHaveProperty('teacher_request');
  });

  it('tahrirlashda 409 last_admin banner (role=alert) da ko‘rinadi va dialog ochiq qoladi', async () => {
    usersApi.updateUser.mockRejectedValue(
      apiError(409, { detail: "Bu oxirgi faol admin: uni o'chirish, nofaol qilish yoki rolini o'zgartirish mumkin emas.", code: 'last_admin' }),
    );
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @cat' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('oxirgi faol admin');
    expect(alert).toHaveTextContent(/boshqa foydalanuvchini admin qiling/i);
    expect(within(dialog).getByRole('button', { name: 'Saqlash' })).toBeEnabled();
  });
});

describe('AdminUsers: o‘chirish 409 xabarlari', () => {
  it('user_has_data: xabar + yo‘l-yo‘riq, "Nofaol qilish" tugmasi paydo bo‘ladi va is_active:false yuboradi', async () => {
    usersApi.deleteUser.mockRejectedValue(
      apiError(409, { detail: "Bu foydalanuvchining testlari, savol banklari yoki natijalari bor, o'chirib bo'lmaydi. Uni nofaol qiling (is_active=false).", code: 'user_has_data' }),
    );
    usersApi.updateUser.mockResolvedValue(U(4, 'cat', 'teacher', { is_active: false }));
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @cat" }));
    const dialog = screen.getByRole('dialog', { name: "Foydalanuvchini o'chirish" });
    expect(within(dialog).queryByRole('button', { name: 'Nofaol qilish' })).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent("o'chirib bo'lmaydi");
    expect(alert).toHaveTextContent(/nofaol qiling/i);
    expect(alert).not.toHaveTextContent('is_active');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Nofaol qilish' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalledWith(4, { is_active: false }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith('@cat nofaol qilindi');
  });

  it('last_admin: xabar ko‘rinadi, "Nofaol qilish" taklif QILINMAYDI', async () => {
    usersApi.deleteUser.mockRejectedValue(apiError(409, { detail: 'Bu oxirgi faol admin.', code: 'last_admin' }));
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @cat" }));
    await userEvent.click(screen.getByRole('button', { name: "Ha, o'chirish" }));
    const alert = await within(screen.getByRole('dialog')).findByRole('alert');
    expect(alert).toHaveTextContent('oxirgi faol admin');
    expect(screen.queryByRole('button', { name: 'Nofaol qilish' })).toBeNull();
  });
});

describe('AdminUsers: filtrlar URL query bilan sinxron', () => {
  it('URL dagi boshlang‘ich qiymatlar so‘rovga tushadi va boshqaruvlarda ko‘rinadi', async () => {
    renderUsers('/admin/users?teacher_request=pending&role=student&active=true&search=al&page=2&page_size=50&ordering=username');
    await screen.findByText('@ali');
    expect(usersApi.listUsers.mock.calls[0][0]).toEqual({
      page: 2,
      page_size: 50,
      search: 'al',
      role: 'student',
      is_active: 'true',
      teacher_request: 'pending',
      ordering: 'username',
    });
    expect(screen.getByLabelText("O'qituvchi so'rovi bo'yicha")).toHaveValue('pending');
    expect(screen.getByLabelText("Rol bo'yicha")).toHaveValue('student');
    expect(screen.getByRole('searchbox', { name: 'Foydalanuvchini qidirish' })).toHaveValue('al');
  });

  it('standart qiymatlar URL ga yozilmaydi; yaroqsiz page/page_size standartga tushadi', async () => {
    renderUsers('/admin/users?page=abc&page_size=9999');
    await screen.findByText('@ali');
    expect(usersApi.listUsers.mock.calls[0][0]).toMatchObject({ page: 1, page_size: 20 });
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'student');
    // yaroqsiz qiymatlar standartga tushgani uchun URL dan ham tozalanadi
    await waitFor(() => expect(loc()).toBe('/admin/users?role=student'));
  });

  it('brauzer orqaga/oldinga filtrlarni tiklaydi (qidiruv maydoni ham)', async () => {
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'student');
    await waitFor(() => expect(loc()).toBe('/admin/users?role=student'));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Foydalanuvchini qidirish' }), 'ali');
    await waitFor(() => expect(loc()).toBe('/admin/users?role=student&search=ali'));

    await userEvent.click(screen.getByRole('button', { name: 'orqaga' }));
    await waitFor(() => expect(loc()).toBe('/admin/users?role=student'));
    await waitFor(() => expect(screen.getByRole('searchbox', { name: 'Foydalanuvchini qidirish' })).toHaveValue(''));
    expect(lastParams()).toMatchObject({ role: 'student', search: '' });

    await userEvent.click(screen.getByRole('button', { name: 'orqaga' }));
    await waitFor(() => expect(loc()).toBe('/admin/users'));
    await waitFor(() => expect(screen.getByLabelText("Rol bo'yicha")).toHaveValue(''));

    await userEvent.click(screen.getByRole('button', { name: 'oldinga' }));
    await waitFor(() => expect(screen.getByLabelText("Rol bo'yicha")).toHaveValue('student'));
  });

  it('sahifa va tartib URL da; ?page=999 (404) -> xato holati, "Qayta urinish" 1-sahifaga qaytaradi va URL ni tozalaydi', async () => {
    usersApi.listUsers.mockImplementation((p) =>
      p.page === 1 ? Promise.resolve(page(ROWS, { count: 45 })) : Promise.reject(apiError(404, { detail: 'Sahifa topilmadi.', code: 'not_found' })),
    );
    renderUsers('/admin/users?page=999');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sahifa topilmadi.');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('@ali')).toBeInTheDocument();
    expect(loc()).toBe('/admin/users');
  });

  it('tartiblash va sahifalash URL ga yoziladi', async () => {
    usersApi.listUsers.mockResolvedValue(page(ROWS, { count: 45 }));
    renderUsers();
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(loc()).toBe('/admin/users?ordering=username'));
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(loc()).toBe('/admin/users?ordering=username&page=2'));
  });
});

describe('AdminUsers: a11y (yangi UI)', () => {
  it('pending qator tugmalari, tasdiqlash va o‘chirish dialoglari: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <AdminUsers />
      </main>,
    );
    await screen.findByText('@ali');
    let violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Tasdiqlash: @ali' }));
    violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
