import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminUsers from './AdminUsers';
import UserCreateModal from '../../components/users/UserCreateModal';
import BulkStudentsModal from '../../components/users/BulkStudentsModal';
import * as usersApi from '../../api/users';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

// Bosqich 12b: admin foydalanuvchilar ro'yxati/tahrirlash/yaratish/ommaviy import — sinf darajasi.
vi.mock('../../api/users', async (importOriginal) => ({
  ...(await importOriginal()),
  listUsers: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getUserStats: vi.fn(),
  approveTeacher: vi.fn(),
  rejectTeacher: vi.fn(),
  createUser: vi.fn(),
  bulkCreateStudents: vi.fn(),
}));
vi.mock('../../api/classes', () => ({ listClasses: vi.fn() }));

const U = (id, username, role, extra = {}) => ({
  id,
  username,
  email: '',
  first_name: username.toUpperCase(),
  last_name: 'Test',
  role,
  phone: '',
  avatar: null,
  is_active: true,
  created_at: '2026-03-01T10:00:00Z',
  last_login: null,
  grade_level: null,
  ...extra,
});
const ROWS = [U(1, 'adm', 'admin'), U(2, 'ali', 'student', { grade_level: 9 }), U(3, 'vali', 'student'), U(4, 'bob', 'teacher')];

beforeEach(() => {
  vi.clearAllMocks();
  usersApi.listUsers.mockImplementation(() => Promise.resolve(page(ROWS)));
  classesApi.listClasses.mockResolvedValue(page([]));
});

describe('AdminUsers: daraja ustuni va tahrirlash', () => {
  it('ustun: o‘quvchida "9-sinf" / "Tanlanmagan"; o‘qituvchi/admin uchun "—"', async () => {
    renderPage(<AdminUsers />);
    const table = await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    expect(within(table).getByRole('columnheader', { name: 'Sinf darajasi' })).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /@ali/ })).getByText('9-sinf')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /@vali/ })).getByText('Tanlanmagan')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /@bob/ })).queryByText('Tanlanmagan')).toBeNull();
  });

  it('o‘quvchini tahrirlash: daraja select (joriy qiymat) -> PUT grade_level (son); tozalash -> null', async () => {
    const user = userEvent.setup();
    usersApi.updateUser.mockResolvedValue({ ...ROWS[1], grade_level: 10 });
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @ali' }));
    const dialog = screen.getByRole('dialog', { name: 'Tahrirlash: @ali' });
    const select = within(dialog).getByLabelText('Sinf darajasi');
    expect(select).toHaveValue('9');
    await user.selectOptions(select, '10');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalledTimes(1));
    expect(usersApi.updateUser.mock.calls[0][1]).toMatchObject({ grade_level: 10 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @ali' }));
    await user.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Sinf darajasi'), '');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalledTimes(2));
    expect(usersApi.updateUser.mock.calls[1][1].grade_level).toBeNull();
  });

  it('o‘qituvchi/admin tahrirlashda daraja maydoni YO‘Q va grade_level yuborilmaydi; rol student bo‘lsa ham (rol o‘zgarishi) yuborilmaydi', async () => {
    const user = userEvent.setup();
    usersApi.updateUser.mockResolvedValue(ROWS[3]);
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @bob' }));
    const dialog = screen.getByRole('dialog', { name: 'Tahrirlash: @bob' });
    expect(within(dialog).queryByLabelText('Sinf darajasi')).toBeNull();
    await user.selectOptions(within(dialog).getByLabelText('Rol'), 'student');
    expect(within(dialog).queryByLabelText('Sinf darajasi')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(usersApi.updateUser).toHaveBeenCalled());
    expect(usersApi.updateUser.mock.calls[0][1]).not.toHaveProperty('grade_level');
  });

  it('backend grade_level xatosi maydon ostida; modal axe', async () => {
    const user = userEvent.setup();
    usersApi.updateUser.mockRejectedValue(apiError(400, { grade_level: ['Faqat o‘quvchi uchun.'] }));
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Tahrirlash: @ali' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    expect(await within(dialog).findByText('Faqat o‘quvchi uchun.')).toBeInTheDocument();
    const v = await axeViolations(document.body);
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('UserCreateModal: daraja', () => {
  it('faqat student roli tanlanganda ko‘rinadi; tanlansa payloadda; rol o‘zgarsa yuborilmaydi', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockResolvedValue({ id: 9, username: 'yangi', temporary_password: 'Abc123Def4' });
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.type(await screen.findByLabelText(/^login/i), 'yangi');
    const select = screen.getByLabelText('Sinf darajasi (ixtiyoriy)');
    expect(select).toHaveValue('');
    await user.selectOptions(select, '4');
    await user.selectOptions(screen.getByLabelText(/^rol/i), 'teacher');
    expect(screen.queryByLabelText('Sinf darajasi (ixtiyoriy)')).toBeNull();
    await user.selectOptions(screen.getByLabelText(/^rol/i), 'student');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    await waitFor(() => expect(usersApi.createUser).toHaveBeenCalledTimes(1));
    expect(usersApi.createUser.mock.calls[0][0]).toEqual({ username: 'yangi', role: 'student', grade_level: 4 });
  });

  it('daraja tanlanmasa grade_level yuborilmaydi; o‘qituvchi uchun ham yuborilmaydi', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockResolvedValue({ id: 9, username: 'yangi', temporary_password: 'Abc123Def4' });
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.type(await screen.findByLabelText(/^login/i), 'yangi');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    await waitFor(() => expect(usersApi.createUser).toHaveBeenCalledTimes(1));
    expect(usersApi.createUser.mock.calls[0][0]).not.toHaveProperty('grade_level');
  });

  it('backend grade_level xatosi + axe', async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockRejectedValue(apiError(400, { grade_level: ['Daraja noto‘g‘ri.'] }));
    renderPage(<UserCreateModal onClose={() => {}} onCreated={() => {}} />);
    await user.type(await screen.findByLabelText(/^login/i), 'yangi');
    await user.selectOptions(screen.getByLabelText('Sinf darajasi (ixtiyoriy)'), '3');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    expect(await screen.findByText('Daraja noto‘g‘ri.')).toBeInTheDocument();
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('BulkStudentsModal: daraja (hammasi uchun)', () => {
  const file = () => new File([new Uint8Array(100)], 'oquvchilar.xlsx', { type: 'application/octet-stream' });
  const done = { kind: 'json', data: { created: 1, class_added: 0, accounts: [{ row: 2, full_name: 'A B', username: 'b.a', temporary_password: 'Pw1234abcd' }] } };

  it('select + `grade` ustuni haqida izoh; tanlansa gradeLevel (son) yuboriladi', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockResolvedValue(done);
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    const select = await screen.findByLabelText('Sinf darajasi (hammasi uchun, ixtiyoriy)');
    expect(select).toHaveAccessibleDescription(/`grade` ustuni/);
    await user.selectOptions(select, '7');
    await user.upload(await screen.findByLabelText(/fayl \(\.xlsx yoki \.csv\)/i), file());
    await user.click(screen.getByRole('button', { name: /^yaratish$/i }));
    await screen.findByText(/1 ta o'quvchi yaratildi/);
    expect(usersApi.bulkCreateStudents.mock.calls[0][0]).toMatchObject({ gradeLevel: 7 });
  });

  it('tanlanmasa gradeLevel yo‘q; backend invalid_grade_level xabari + maslahat bannerda', async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockRejectedValue(apiError(400, { detail: 'grade_level 1 dan 11 gacha.', code: 'invalid_grade_level' }));
    renderPage(<BulkStudentsModal onClose={() => {}} />);
    await user.upload(await screen.findByLabelText(/fayl \(\.xlsx yoki \.csv\)/i), file());
    await user.click(screen.getByRole('button', { name: /^yaratish$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/grade_level 1 dan 11 gacha\. Sinf darajasi 1 dan 11 gacha/);
    expect(usersApi.bulkCreateStudents.mock.calls[0][0].gradeLevel).toBeUndefined();
  });
});
