import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminUsers from './AdminUsers';
import * as usersApi from '../../api/users';
import * as classesApi from '../../api/classes';
import { apiError, page, renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';

vi.mock('../../api/users', async (importOriginal) => ({
  ...(await importOriginal()),
  listUsers: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getUserStats: vi.fn(),
  approveTeacher: vi.fn(),
  rejectTeacher: vi.fn(),
  resetPassword: vi.fn(),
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
  ...extra,
});
const ROWS = [U(1, 'adm', 'admin'), U(2, 'ali', 'student'), U(3, 'bob', 'teacher', { is_active: false })];

beforeEach(() => {
  vi.clearAllMocks();
  usersApi.listUsers.mockImplementation(() => Promise.resolve(page(ROWS)));
  classesApi.listClasses.mockResolvedValue(page([{ id: 3, name: '9-A', owner_name: 'Ustoz' }]));
});

describe('AdminUsers: parolni tiklash', () => {
  it("o'zi uchun va nofaol foydalanuvchi uchun disabled (izoh bilan); boshqalar uchun faol", async () => {
    renderPage(<AdminUsers />);
    const table = await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    const self = within(within(table).getByRole('row', { name: /@adm/ })).getByRole('button', { name: /parolni tiklash/i });
    expect(self).toBeDisabled();
    expect(self).toHaveAccessibleName(/o'zingiz uchun mumkin emas/);
    const inactive = within(within(table).getByRole('row', { name: /@bob/ })).getByRole('button', { name: /parolni tiklash/i });
    expect(inactive).toBeDisabled();
    expect(inactive).toHaveAccessibleName(/nofaol/);
    expect(within(within(table).getByRole('row', { name: /@ali/ })).getByRole('button', { name: 'Parolni tiklash: @ali' })).toBeEnabled();
  });

  it('tiklash oqimi: tasdiq -> parol oynasi; 429 xabari', async () => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockRejectedValueOnce(apiError(429, {}, { 'retry-after': '9' }));
    usersApi.resetPassword.mockResolvedValueOnce({ username: 'ali', full_name: 'ALI Test', temporary_password: 'Hq45wErTy9', must_change_password: true });
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: 'Parolni tiklash: @ali' }));
    await user.click(await screen.findByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('9 soniyadan keyin');
    await user.click(screen.getByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByTestId('temp-password')).toHaveTextContent('Hq45wErTy9');
    expect(usersApi.resetPassword).toHaveBeenCalledWith(2);
  });
});

describe('AdminUsers: yangi foydalanuvchi va ommaviy yaratish', () => {
  it("yaratilgach natija modali (bir xil komponent), ro'yxat yangilanadi, yopilganda parol yo'q", async () => {
    const user = userEvent.setup();
    usersApi.createUser.mockResolvedValue({ ...U(9, 'yangi', 'student'), temporary_password: 'Nn12abCDef' });
    renderPage(<AdminUsers />);
    await screen.findByRole('table', { name: "Foydalanuvchilar ro'yxati" });
    const before = usersApi.listUsers.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Yangi foydalanuvchi' }));
    await user.type(await screen.findByLabelText(/^login/i), 'yangi');
    await user.click(screen.getByRole('button', { name: 'Yaratish' }));
    const dialog = await screen.findByRole('dialog', { name: 'Foydalanuvchi yaratildi' });
    expect(within(dialog).getByTestId('temp-password')).toHaveTextContent('Nn12abCDef');
    await waitFor(() => expect(usersApi.listUsers.mock.calls.length).toBeGreaterThan(before));
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(within(dialog).getAllByRole('button', { name: 'Yopish' }).at(-1));
    expect(document.body.textContent).not.toContain('Nn12abCDef');
  });

  it("O'quvchilarni fayldan yaratish admin uchun sinf Select bilan ochiladi", async () => {
    const user = userEvent.setup();
    renderPage(<AdminUsers />);
    await user.click(await screen.findByRole('button', { name: /o'quvchilarni fayldan yaratish/i }));
    const dialog = await screen.findByRole('dialog', { name: "O'quvchilarni fayldan yaratish" });
    expect(await within(dialog).findByRole('option', { name: '9-A (Ustoz)' })).toBeInTheDocument();
  });
});
