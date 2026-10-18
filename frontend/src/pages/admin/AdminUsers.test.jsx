import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminUsers from './AdminUsers';
import * as usersApi from '../../api/users';
import { apiError, deferred, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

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
  phone: '',
  avatar: null,
  is_active: true,
  created_at: '2026-03-01T10:00:00Z',
  last_login: null,
  ...extra,
});
const ROWS = [U(1, 'adm', 'admin', { last_login: '2026-10-01T09:30:00Z' }), U(2, 'ali', 'student'), U(3, 'bob', 'teacher', { is_active: false })];

const lastParams = () => usersApi.listUsers.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.clearAllMocks();
  usersApi.listUsers.mockImplementation(() => Promise.resolve(page(ROWS)));
});

describe('AdminUsers: holatlar', () => {
  it('yuklanish (skeleton, status) -> muvaffaqiyat: barcha ustunlar va badge lar', async () => {
    const d = deferred();
    usersApi.listUsers.mockReturnValueOnce(d.promise);
    renderPage(<AdminUsers />);
    expect(screen.getByRole('heading', { level: 1, name: 'Foydalanuvchilar' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    d.resolve(page(ROWS));

    const table = await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    expect(screen.queryByRole('status')).toBeNull();
    const bobRow = within(table).getByRole('row', { name: /@bob/ });
    expect(within(bobRow).getByText('Nofaol')).toBeInTheDocument();
    expect(within(bobRow).getByText("O'qituvchi")).toBeInTheDocument();
    expect(within(bobRow).getByText('Hech qachon')).toBeInTheDocument();
    expect(within(bobRow).getByText('bob@x.uz')).toBeInTheDocument();
    const admRow = within(table).getByRole('row', { name: /@adm/ });
    expect(within(admRow).getByText('Siz')).toBeInTheDocument();
    expect(within(admRow).getByText('01.10.2026', { exact: false })).toBeInTheDocument();
  });

  it('bo‘sh (filtrsiz): "Hozircha foydalanuvchilar yo‘q"', async () => {
    usersApi.listUsers.mockResolvedValue(page([]));
    renderPage(<AdminUsers />);
    expect(await screen.findByText("Hozircha foydalanuvchilar yo'q")).toBeInTheDocument();
  });

  it('bo‘sh (filtr bilan): "Hech narsa topilmadi"', async () => {
    usersApi.listUsers.mockResolvedValue(page([]));
    renderPage(<AdminUsers />);
    await userEvent.selectOptions(await screen.findByLabelText("Rol bo'yicha"), 'teacher');
    expect(await screen.findByText('Hech narsa topilmadi')).toBeInTheDocument();
  });

  it('xato: role=alert, server xabari va "Qayta urinish" qayta so‘raydi', async () => {
    usersApi.listUsers.mockRejectedValueOnce(apiError(403, { detail: 'Faqat admin uchun.', code: 'permission_denied' }));
    renderPage(<AdminUsers />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Faqat admin uchun.');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('@ali')).toBeInTheDocument();
    expect(usersApi.listUsers).toHaveBeenCalledTimes(2);
  });

  it('429 va 500 xabarlari tushunarli', async () => {
    usersApi.listUsers.mockRejectedValueOnce(apiError(429, {}, { 'retry-after': '7' }));
    renderPage(<AdminUsers />);
    expect(await screen.findByRole('alert')).toHaveTextContent('7 soniyadan keyin');
  });

  it('500 xabari', async () => {
    usersApi.listUsers.mockRejectedValueOnce(apiError(500, '<html>'));
    renderPage(<AdminUsers />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
  });

  it('mavjud bo‘lmagan sahifa (404): "Qayta urinish" 1-sahifaga qaytaradi', async () => {
    usersApi.listUsers.mockImplementation((p) =>
      p.page === 1 ? Promise.resolve(page(ROWS, { count: 45 })) : Promise.reject(apiError(404, { detail: 'Invalid page.' })),
    );
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 3' }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: /qayta urinish/i }));
    expect(await screen.findByText('@ali')).toBeInTheDocument();
    expect(lastParams().page).toBe(1);
  });
});

describe('AdminUsers: filtr, qidiruv, tartib, sahifalash', () => {
  it('boshlang‘ich so‘rov parametrlari va signal', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    const [params, opts] = usersApi.listUsers.mock.calls[0];
    expect(params).toEqual({ page: 1, page_size: 20, search: '', role: '', is_active: '', teacher_request: '', ordering: '-created_at' });
    expect(opts.signal).toBeInstanceOf(AbortSignal);
  });

  it('qidiruv debounce bilan yuboriladi (har harf uchun emas) va 1-sahifaga qaytaradi', async () => {
    usersApi.listUsers.mockResolvedValue(page(ROWS, { count: 45 }));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await waitFor(() => expect(lastParams().page).toBe(2));
    usersApi.listUsers.mockClear();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Foydalanuvchini qidirish' }), 'ali');
    expect(usersApi.listUsers).not.toHaveBeenCalled();
    await waitFor(() => expect(usersApi.listUsers).toHaveBeenCalledTimes(1));
    expect(lastParams()).toMatchObject({ search: 'ali', page: 1 });
  });

  it('rol va holat filtrlari parametrga tushadi', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'teacher');
    await waitFor(() => expect(lastParams().role).toBe('teacher'));
    await userEvent.selectOptions(screen.getByLabelText("Holat bo'yicha"), 'false');
    await waitFor(() => expect(lastParams()).toMatchObject({ role: 'teacher', is_active: 'false', page: 1 }));
  });

  it('ustun sarlavhasi bo‘yicha tartiblash: aria-sort va ordering parametri', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    expect(screen.getByRole('columnheader', { name: "Ro'yxatdan o'tgan" })).toHaveAttribute('aria-sort', 'descending');
    await userEvent.click(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(lastParams().ordering).toBe('username'));
    expect(screen.getByRole('columnheader', { name: 'Login' })).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(lastParams().ordering).toBe('-username'));
  });

  it('sahifalash: keyingi sahifa va sahifa hajmi (1-sahifaga qaytadi)', async () => {
    usersApi.listUsers.mockResolvedValue(page(ROWS, { count: 45 }));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Keyingi sahifa' }));
    await waitFor(() => expect(lastParams().page).toBe(2));
    await userEvent.selectOptions(screen.getByLabelText('Sahifada'), '50');
    await waitFor(() => expect(lastParams()).toMatchObject({ page: 1, page_size: 50 }));
  });

  it('STALE: tez filtr o‘zgarishida eski (sekin) javob yangisini bosib ketmaydi', async () => {
    const slow = deferred();
    usersApi.listUsers
      .mockImplementationOnce(() => Promise.resolve(page(ROWS)))
      .mockImplementationOnce(() => slow.promise) // role=teacher (sekin)
      .mockImplementationOnce(() => Promise.resolve(page([U(2, 'ali', 'student')]))); // role=student (tez)
    renderPage(<AdminUsers />);
    await screen.findByText('@bob');
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'teacher');
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'student');
    await waitFor(() => expect(screen.queryByText('@bob')).toBeNull());
    slow.resolve(page([U(3, 'bob', 'teacher')]));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByText('@ali')).toBeInTheDocument();
    expect(screen.queryByText('@bob')).toBeNull();
    expect(screen.getByLabelText("Rol bo'yicha")).toHaveValue('student');
  });

  it('so‘rov bekor qilinadi: filtr o‘zgarganda oldingi signal abort bo‘ladi', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    const firstSignal = usersApi.listUsers.mock.calls[0][1].signal;
    await userEvent.selectOptions(screen.getByLabelText("Rol bo'yicha"), 'teacher');
    expect(firstSignal.aborted).toBe(true);
  });
});

describe('AdminUsers: tahrirlash', () => {
  it('modal ochiladi, saqlanganda updateUser to‘g‘ri payload bilan chaqiriladi, ro‘yxat yangilanadi, fokus qaytadi', async () => {
    usersApi.updateUser.mockResolvedValue(U(2, 'ali', 'teacher'));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    const opener = screen.getByRole('button', { name: 'Tahrirlash: @ali' });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Tahrirlash: @ali' });
    const first = within(dialog).getByLabelText('Ism');
    await userEvent.clear(first);
    await userEvent.type(first, 'Aliyev');
    await userEvent.selectOptions(within(dialog).getByLabelText('Rol'), 'teacher');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /faol/i }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(usersApi.updateUser).toHaveBeenCalledWith(2, {
      first_name: 'Aliyev',
      last_name: 'Test',
      email: 'ali@x.uz',
      phone: '',
      role: 'teacher',
      is_active: false,
    });
    expect(usersApi.listUsers).toHaveBeenCalledTimes(2);
    expect(opener).toHaveFocus();
  });

  it('server maydon xatosi shu maydon ostida chiqadi, modal ochiq qoladi', async () => {
    usersApi.updateUser.mockRejectedValue(apiError(400, { email: ['Enter a valid email address.'] }));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    const email = await within(dialog).findByLabelText('Email');
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'));
    expect(email).toHaveAccessibleDescription('Enter a valid email address.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Saqlash' })).toBeEnabled();
  });

  it('umumiy xato (500) banner sifatida', async () => {
    usersApi.updateUser.mockRejectedValue(apiError(500, '<html>'));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik');
  });

  it('o‘zini tahrirlash: rol va faollik o‘chiq va payload ga kirmaydi; AuthContext yangilanadi', async () => {
    usersApi.updateUser.mockResolvedValue(ROWS[0]);
    const { auth } = renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @adm' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Rol')).toBeDisabled();
    expect(within(dialog).getByRole('checkbox', { name: /faol/i })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalled());
    expect(usersApi.updateUser.mock.calls[0][1]).not.toHaveProperty('role');
    expect(usersApi.updateUser.mock.calls[0][1]).not.toHaveProperty('is_active');
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalled());
  });

  it('Esc bilan yopiladi (saqlamasdan)', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(usersApi.updateUser).not.toHaveBeenCalled();
  });
});

describe('AdminUsers: o‘chirish', () => {
  it('o‘zi uchun "O‘chirish" tugmasi o‘chiq va sababi nomida', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    const own = screen.getByRole('button', { name: /o'zingizni o'chira olmaysiz/i });
    expect(own).toBeDisabled();
    expect(screen.getByRole('button', { name: "O'chirish: @ali" })).toBeEnabled();
  });

  it('tasdiqlash oynasi nofaol qilishni tavsiya qiladi (CASCADE endi yo‘q); tasdiqlansa deleteUser chaqiriladi', async () => {
    usersApi.deleteUser.mockResolvedValue(undefined);
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @ali" }));
    const dialog = screen.getByRole('dialog', { name: "Foydalanuvchini o'chirish" });
    expect(dialog).toHaveTextContent(/nofaol qiling/i);
    expect(dialog).not.toHaveTextContent(/birga o'chib ketadi/i);
    await userEvent.click(within(dialog).getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(usersApi.deleteUser).toHaveBeenCalledWith(2);
    expect(usersApi.listUsers).toHaveBeenCalledTimes(2);
  });

  it('bekor qilinsa deleteUser chaqirilmaydi', async () => {
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @ali" }));
    await userEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(usersApi.deleteUser).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('server rad etsa (400) xabar dialog ichida role=alert, dialog ochiq', async () => {
    usersApi.deleteUser.mockRejectedValue(apiError(400, { detail: "O'zingizni o'chira olmaysiz.", code: 'cannot_delete_self' }));
    renderPage(<AdminUsers />);
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @bob" }));
    await userEvent.click(screen.getByRole('button', { name: "Ha, o'chirish" }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent("O'zingizni o'chira olmaysiz.");
  });

  it('oxirgi sahifadagi yagona yozuv o‘chirilsa oldingi sahifaga o‘tadi', async () => {
    usersApi.deleteUser.mockResolvedValue(undefined);
    usersApi.listUsers.mockImplementation((p) => Promise.resolve(p.page === 2 ? page([U(2, 'ali', 'student')], { count: 21 }) : page(ROWS, { count: 21 })));
    renderPage(<AdminUsers />);
    await screen.findByText('@bob');
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 2' }));
    await screen.findByText('@ali');
    await userEvent.click(screen.getByRole('button', { name: "O'chirish: @ali" }));
    await userEvent.click(screen.getByRole('button', { name: "Ha, o'chirish" }));
    await waitFor(() => expect(lastParams().page).toBe(1));
  });
});

describe('AdminUsers: a11y', () => {
  it('jadval va ochiq modal: axe violation yo‘q', async () => {
    renderPage(
      <main>
        <AdminUsers />
      </main>,
    );
    await screen.findByText('@ali');
    let violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Tahrirlash: @ali' }));
    violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
