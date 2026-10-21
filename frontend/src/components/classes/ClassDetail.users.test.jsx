import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as classesApi from '../../api/classes';
import * as testsApi from '../../api/tests';
import * as usersApi from '../../api/users';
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
  listClasses: vi.fn(),
}));
vi.mock('../../api/tests', () => ({ listTests: vi.fn() }));
vi.mock('../../api/users', async (importOriginal) => ({ ...(await importOriginal()), resetPassword: vi.fn(), bulkCreateStudents: vi.fn() }));

const CLASS = { id: 4, name: '9-A', description: '', owner: 7, owner_name: 'Ustoz', students_count: 1, tests_count: 0, created_at: '2026-02-01T10:00:00Z' };
const STUDENT = { id: 11, username: 'ali', full_name: 'Ali Valiyev', joined_at: '2026-02-02T10:00:00Z', last_login: null };

const renderDetail = (mode = 'teacher') =>
  renderPage(<ClassDetail mode={mode} />, {
    route: `/${mode}/classes/4`,
    path: `/${mode}/classes/:id`,
    user: makeUser(mode, { id: 7 }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  classesApi.getClass.mockResolvedValue(CLASS);
  classesApi.listStudents.mockResolvedValue(page([STUDENT]));
  testsApi.listTests.mockResolvedValue(page([]));
});

describe.each(['teacher', 'admin'])("Sinf tafsiloti (%s): parolni tiklash va fayldan qo'shish", (mode) => {
  it("a'zo qatorida Parolni tiklash -> tasdiq -> vaqtinchalik parol -> yopilganda tozalanadi", async () => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockResolvedValue({ username: 'ali', full_name: 'Ali Valiyev', temporary_password: 'Zx83kLmN2p', must_change_password: true });
    renderDetail(mode);
    const row = await screen.findByRole('row', { name: /Ali Valiyev/ });
    await user.click(within(row).getByRole('button', { name: /parolni tiklash: ali valiyev/i }));
    await user.click(await screen.findByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByTestId('temp-password')).toHaveTextContent('Zx83kLmN2p');
    expect(usersApi.resetPassword).toHaveBeenCalledWith(11);
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    await user.click(screen.getAllByRole('button', { name: 'Yopish' }).at(-1));
    expect(screen.queryByTestId('temp-password')).toBeNull();
    expect(document.body.textContent).not.toContain('Zx83kLmN2p');
  });

  it("teacher uchun begona o'quvchi (404) xabari", async () => {
    const user = userEvent.setup();
    usersApi.resetPassword.mockRejectedValue(apiError(404, { detail: 'Not found.' }));
    renderDetail(mode);
    const row = await screen.findByRole('row', { name: /Ali Valiyev/ });
    await user.click(within(row).getByRole('button', { name: /parolni tiklash/i }));
    await user.click(await screen.findByRole('button', { name: /ha, parolni tiklash/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/sizning sinfingizga tegishli emas/);
  });

  it("Fayldan qo'shish sinf oldindan tanlangan modalni ochadi; muvaffaqiyatda a'zolar qayta yuklanadi", async () => {
    const user = userEvent.setup();
    usersApi.bulkCreateStudents.mockResolvedValue({
      kind: 'json',
      data: { created: 1, class_added: 1, accounts: [{ row: 2, full_name: 'A B', username: 'b.a', temporary_password: 'Pw1234abcd' }] },
    });
    renderDetail(mode);
    await screen.findByRole('row', { name: /Ali Valiyev/ });
    const before = classesApi.listStudents.mock.calls.length;
    await user.click(screen.getByRole('button', { name: /fayldan qo'shish/i }));
    const dialog = await screen.findByRole('dialog', { name: "O'quvchilarni fayldan yaratish" });
    expect(within(dialog).getByText('9-A')).toBeInTheDocument();
    await user.upload(within(dialog).getByLabelText(/fayl \(\.xlsx yoki \.csv\)/i), new File(['full_name\nA B'], 'a.csv'));
    await user.click(within(dialog).getByRole('button', { name: /^yaratish$/i }));
    await screen.findByRole('table', { name: 'Yaratilgan akkauntlar' });
    expect(usersApi.bulkCreateStudents.mock.calls[0][0]).toMatchObject({ classId: '4' });
    expect(classesApi.listStudents.mock.calls.length).toBeGreaterThan(before);
  });

  it("O'quvchi qo'shish modalidagi havola ommaviy yaratishga o'tkazadi", async () => {
    const user = userEvent.setup();
    renderDetail(mode);
    await screen.findByRole('row', { name: /Ali Valiyev/ });
    await user.click(screen.getByRole('button', { name: /^o'quvchi qo'shish$/i }));
    await user.click(await screen.findByRole('button', { name: /excel\/csv fayldan yangi akkauntlar yarating/i }));
    expect(await screen.findByRole('dialog', { name: "O'quvchilarni fayldan yaratish" })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /o'quvchilarni qo'shish/i })).toBeNull();
  });
});
