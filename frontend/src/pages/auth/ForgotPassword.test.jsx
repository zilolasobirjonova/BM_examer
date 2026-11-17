import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import tokenStorage from '../../api/tokenStorage';
import * as authApi from '../../api/auth';
import { makeUser, renderApp } from '../../test/renderApp';
import { renderPage } from '../../test/renderPage';
import { axeViolations, formatViolations } from '../../test/axe';
import ForgotPassword from './ForgotPassword';

vi.mock('../../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));
vi.mock('../../api/users', () => ({ getUserStats: vi.fn(() => new Promise(() => {})) }));
vi.mock('../../api/results', () => ({ getResultsStats: vi.fn(() => new Promise(() => {})), getMyResults: vi.fn(() => new Promise(() => {})) }));
vi.mock('../../api/studentTests', () => ({ listStudentTests: vi.fn(() => new Promise(() => {})) }));

const NO_CONTACTS = { telegram: null, email: null, phone: null, any: false };
const ALL_CONTACTS = {
  telegram: { label: '@bm_examer', href: 'https://t.me/bm_examer' },
  email: { label: 'admin@example.uz', href: 'mailto:admin@example.uz' },
  phone: { label: '+998 90 123 45 67', href: 'tel:+998901234567' },
  any: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('Parolni unutdingizmi?', () => {
  it('Login sahifasida havola bor va /forgot-password ga olib boradi', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    const link = await screen.findByRole('link', { name: 'Parolni unutdingizmi?' });
    expect(link).toHaveAttribute('href', '/forgot-password');
    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: 'Parolni unutdingizmi?' })).toBeInTheDocument();
    expect(document.title).toContain('Parolni unutdingizmi?');
  });

  it("tushuntirish: o'quvchi, o'qituvchi, email orqali tiklash yo'qligi", async () => {
    renderApp('/forgot-password');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('heading', { level: 2, name: "O'quvchi bo'lsangiz" })).toBeInTheDocument();
    expect(screen.getByText(/vaqtinchalik parol beradi/)).toBeInTheDocument();
    expect(screen.getByText(/yangi parol qo'yishingiz so'raladi/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: "O'qituvchi bo'lsangiz" })).toBeInTheDocument();
    expect(screen.getByText('Sayt administratoriga murojaat qiling.')).toBeInTheDocument();
  });

  it('"Login sahifasiga qaytish" havolasi /login ga qaytaradi', async () => {
    const user = userEvent.setup();
    renderApp('/forgot-password');
    await user.click(await screen.findByRole('link', { name: 'Login sahifasiga qaytish' }));
    expect(await screen.findByRole('heading', { name: /tizimga kirish/i })).toBeInTheDocument();
  });

  it("kirgan foydalanuvchi o'z paneliga yo'naltiriladi", async () => {
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('student'));
    renderApp('/forgot-password');
    expect(await screen.findByRole('heading', { name: "O'quvchi paneli" }, { timeout: 15000 })).toBeInTheDocument();
  });

  it('contact berilganda ko\'rinadi (telegram, email, telefon)', () => {
    renderPage(<ForgotPassword contacts={ALL_CONTACTS} />, { user: null });
    const region = screen.getByRole('region', { name: "Administrator bilan bog'lanish" });
    expect(within(region).getByRole('link', { name: /@bm_examer/ })).toHaveAttribute('href', 'https://t.me/bm_examer');
    expect(within(region).getByRole('link', { name: /admin@example.uz/ })).toHaveAttribute('href', 'mailto:admin@example.uz');
    expect(within(region).getByRole('link', { name: /\+998 90 123 45 67/ })).toHaveAttribute('href', 'tel:+998901234567');
  });

  it("contact bo'sh bo'lsa aloqa bloki chiqmaydi", () => {
    renderPage(<ForgotPassword contacts={NO_CONTACTS} />, { user: null });
    expect(screen.queryByRole('region', { name: "Administrator bilan bog'lanish" })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Login sahifasiga qaytish' })).toHaveAttribute('href', '/login');
  });

  it('axe: contact bor va yo\'q holatida buzilish yo\'q', async () => {
    for (const contacts of [ALL_CONTACTS, NO_CONTACTS]) {
      const { container, unmount } = renderPage(<ForgotPassword contacts={contacts} />, { user: null });
      const violations = await axeViolations(container, { region: true });
      expect(violations, formatViolations(violations)).toEqual([]);
      unmount();
    }
  });
});
