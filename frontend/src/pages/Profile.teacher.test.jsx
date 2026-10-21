import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';
import Profile from './Profile';
import * as authApi from '../api/auth';
import { makeUser } from '../test/renderApp';
import { apiError, renderPage } from '../test/renderPage';
import { axeViolations, formatViolations } from '../test/axe';

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('../api/auth', () => ({
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  requestTeacher: vi.fn(),
  getProfile: vi.fn(),
}));

const student = (teacher_request = '') => makeUser('student', { id: 9, username: 'stud', teacher_request });

beforeEach(() => vi.clearAllMocks());

describe('Profile: o‘qituvchi bo‘lish so‘rovi (student)', () => {
  it('"" -> "O‘qituvchi bo‘lishni so‘rash" tugmasi; tasdiq oynasi; yuborilgach profil (setUser) yangilanadi', async () => {
    const updated = student('pending');
    authApi.requestTeacher.mockResolvedValue(updated);
    const { auth } = renderPage(<Profile />, { user: student('') });
    const section = screen.getByRole('region', { name: "O'qituvchi bo'lish" });
    const btn = within(section).getByRole('button', { name: "O'qituvchi bo'lishni so'rash" });
    await userEvent.click(btn);
    const dialog = screen.getByRole('dialog', { name: "O'qituvchi bo'lishni so'rash" });
    expect(authApi.requestTeacher).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: "So'rov yuborish" }));
    await waitFor(() => expect(authApi.requestTeacher).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(auth.setUser).toHaveBeenCalledWith(updated));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.success).toHaveBeenCalled();
  });

  it('"pending" -> "ko‘rib chiqilmoqda" badge, so‘rash tugmasi YO‘Q', () => {
    renderPage(<Profile />, { user: student('pending') });
    const section = screen.getByRole('region', { name: "O'qituvchi bo'lish" });
    expect(within(section).getByText('Kutilmoqda')).toBeInTheDocument();
    expect(section).toHaveTextContent("So'rovingiz ko'rib chiqilmoqda");
    expect(within(section).queryByRole('button')).toBeNull();
  });

  it('"rejected" -> "rad etilgan" + "Qayta so‘rash" tugmasi ishlaydi', async () => {
    authApi.requestTeacher.mockResolvedValue(student('pending'));
    renderPage(<Profile />, { user: student('rejected') });
    const section = screen.getByRole('region', { name: "O'qituvchi bo'lish" });
    expect(within(section).getByText('Rad etilgan')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: "Qayta so'rash" }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: "So'rov yuborish" }));
    await waitFor(() => expect(authApi.requestTeacher).toHaveBeenCalled());
  });

  it('409 already_requested: muloyim xabar, profil serverdan yangilanadi, dialog yopiladi (xato ko‘rsatilmaydi)', async () => {
    authApi.requestTeacher.mockRejectedValue(apiError(409, { detail: "O'qituvchi bo'lish so'rovi allaqachon yuborilgan.", code: 'already_requested' }));
    const { auth } = renderPage(<Profile />, { user: student('') });
    await userEvent.click(screen.getByRole('button', { name: "O'qituvchi bo'lishni so'rash" }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: "So'rov yuborish" }));
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/allaqachon yuborilgan/));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('boshqa xato (500) dialog ichida ko‘rinadi, dialog ochiq', async () => {
    authApi.requestTeacher.mockRejectedValue(apiError(500, '<html>'));
    renderPage(<Profile />, { user: student('') });
    await userEvent.click(screen.getByRole('button', { name: "O'qituvchi bo'lishni so'rash" }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: "So'rov yuborish" }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Serverda xatolik');
  });

  it.each(['teacher', 'admin'])('%s uchun blok ko‘rinmaydi', (role) => {
    renderPage(<Profile />, { user: makeUser(role, { teacher_request: '' }) });
    expect(screen.queryByRole('region', { name: "O'qituvchi bo'lish" })).toBeNull();
    expect(screen.queryByText("O'qituvchi bo'lishni so'rash")).toBeNull();
  });

  it.each(['', 'pending', 'rejected'])('a11y: holat "%s" va tasdiq dialogi axe violation siz', async (state) => {
    renderPage(
      <main>
        <Profile />
      </main>,
      { user: student(state) },
    );
    let violations = await axeViolations(document.body);
    expect(violations, formatViolations(violations)).toEqual([]);
    const open = screen.queryByRole('button', { name: /so'rash/ });
    if (open) {
      await userEvent.click(open);
      violations = await axeViolations(document.body);
      expect(violations, formatViolations(violations)).toEqual([]);
    }
  });
});

describe('Profile: akkaunt almashganda forma yangilanadi', () => {
  it('boshqa foydalanuvchi (storage event orqali) kelsa ism maydoni yangi qiymat bilan to‘ldiriladi', async () => {
    const { rerender } = renderPage(<Profile />, { user: makeUser('student', { id: 1, username: 'a', first_name: 'Ali' }) });
    expect(screen.getByLabelText('Ism')).toHaveValue('Ali');
    const { AuthContext } = await import('../context/auth-context');
    const { MemoryRouter } = await import('react-router-dom');
    const { ThemeProvider } = await import('../context/ThemeContext');
    rerender(
      <MemoryRouter>
        <ThemeProvider>
        <AuthContext.Provider
          value={{ user: makeUser('student', { id: 2, username: 'b', first_name: 'Bobur' }), loading: false, setUser: vi.fn(), refreshUser: vi.fn(), logout: vi.fn() }}
        >
          <Profile />
        </AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Ism')).toHaveValue('Bobur');
  });
});
