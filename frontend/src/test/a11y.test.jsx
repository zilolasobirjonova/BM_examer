import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import tokenStorage from '../api/tokenStorage';
import * as authApi from '../api/auth';
import { makeUser, renderApp } from './renderApp';
import { axeViolations, formatViolations } from './axe';
import Modal from '../components/common/Modal';
import Input from '../components/common/Input';
import Button from '../components/common/Button';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn().mockResolvedValue({}),
}));

vi.mock('../api/users', () => ({ getUserStats: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/results', () => ({ getResultsStats: vi.fn(() => new Promise(() => {})), getMyResults: vi.fn(() => new Promise(() => {})) }));
vi.mock('../api/studentTests', () => ({ listStudentTests: vi.fn(() => new Promise(() => {})) }));

async function expectNoViolations(container, opts) {
  const violations = await axeViolations(container, opts);
  expect(violations, formatViolations(violations)).toEqual([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  tokenStorage.clear();
});

describe('a11y (axe-core, jsdom; kontrastsiz)', () => {
  it('Login', async () => {
    const { container } = renderApp('/login');
    await screen.findByRole('heading', { name: /tizimga kirish/i });
    expect(screen.getByRole('main')).toBeInTheDocument();
    await expectNoViolations(container, { region: true });
  });

  it('Login: xato holati (role=alert, aria-invalid)', async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/login');
    await user.click(await screen.findByRole('button', { name: /^kirish$/i }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    await expectNoViolations(container, { region: true });
  });

  it('Register', async () => {
    const { container } = renderApp('/register');
    await screen.findByRole('heading', { name: /ro'yxatdan o'tish/i });
    await expectNoViolations(container, { region: true });
  });

  it('404', async () => {
    const { container } = renderApp('/yo-q');
    await screen.findByRole('heading', { name: /sahifa topilmadi/i });
    await expectNoViolations(container, { region: true });
  });

  it.each([['student', "O'quvchi paneli"], ['teacher', "O'qituvchi paneli"], ['admin', 'Admin panel']])(
    'AppLayout (Navbar + Sidebar + Footer + dashboard) — %s',
    async (role, heading) => {
      tokenStorage.setTokens({ access: 'a', refresh: 'r' });
      authApi.getProfile.mockResolvedValue(makeUser(role));
      const { container } = renderApp(`/${role}`);
      await screen.findByRole('heading', { name: heading }, { timeout: 15000 });
      // testing-library <main> ichidagi <header> ni ham 'banner' deb hisoblaydi, shuning uchun to'g'ridan-to'g'ri tekshiramiz.
      expect(container.querySelector('body > div header.navbar, header.navbar')).toBeInTheDocument();
      expect(screen.getByRole('main')).toBeInTheDocument();
      expect(screen.getByRole('contentinfo')).toBeInTheDocument();
      expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0);
      await expectNoViolations(container, { region: true });
    },
  );

  it('Navbar: foydalanuvchi menyusi ochiq', async () => {
    const user = userEvent.setup();
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('teacher'));
    const { container } = renderApp('/teacher');
    await user.click(await screen.findByRole('button', { name: /foydalanuvchi menyusi/i }));
    expect(await screen.findByRole('link', { name: 'Profil' })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).toBeNull();
    await expectNoViolations(container, { region: true });
  });

  it('Sidebar: mobil drawer ochiq', async () => {
    const user = userEvent.setup();
    tokenStorage.setTokens({ access: 'a', refresh: 'r' });
    authApi.getProfile.mockResolvedValue(makeUser('admin'));
    const { container } = renderApp('/admin');
    const burger = await screen.findByRole('button', { name: /menyuni ochish/i });
    await user.click(burger);
    expect(burger).toHaveAttribute('aria-expanded', 'true');
    const sidebar = container.querySelector('#app-sidebar');
    expect(within(sidebar).getByRole('navigation')).toBeInTheDocument();
    await expectNoViolations(container, { region: true });
  });

  it('Modal: sarlavha, forma va footer bilan', async () => {
    render(
      <MemoryRouter>
        <main>
          <h1>Sahifa</h1>
          <Modal open onClose={() => {}} title="Testni o'chirish" footer={<Button>Tasdiqlash</Button>}>
            <Input label="Sabab" hint="Ixtiyoriy" />
          </Modal>
        </main>
      </MemoryRouter>,
    );
    const dialog = await screen.findByRole('dialog', { name: "Testni o'chirish" });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expectNoViolations(document.body);
  });

  it('Modal: sarlavhasiz bo‘lsa ham aria-label talab qilinadi (nomsiz dialog — violation)', async () => {
    render(
      <Modal open onClose={() => {}}>
        <p>Matn</p>
      </Modal>,
    );
    const violations = await axeViolations(document.body);
    // Hujjatlangan cheklov: title bermasdan Modal ishlatilmasin.
    expect(violations.map((v) => v.id)).toContain('aria-dialog-name');
  });
});
