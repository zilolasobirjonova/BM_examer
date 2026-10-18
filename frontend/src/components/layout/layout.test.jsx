import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../context/auth-context';
import { ThemeProvider } from '../../context/ThemeContext';
import { makeUser } from '../../test/renderApp';
import { deferred } from '../../test/renderPage';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import AppLayout from './AppLayout';

function withAuth(ui, { user = makeUser('admin', { username: 'adm' }), logout = vi.fn().mockResolvedValue() } = {}) {
  const auth = { user, loading: false, logout, setUser: vi.fn(), refreshUser: vi.fn() };
  return {
    auth,
    ...render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>{ui}</AuthContext.Provider>
          <button type="button">tashqaridagi tugma</button>
        </ThemeProvider>
      </MemoryRouter>,
    ),
  };
}

describe('Navbar: foydalanuvchi menyusi (disclosure naqshi)', () => {
  it('ARIA menu/menuitem rollari YO‘Q; trigger aria-expanded bilan, panel oddiy link va button', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-haspopup');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('menuitem')).toBeNull();
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('button', { name: 'Chiqish' })).toBeInTheDocument();
    expect(document.getElementById(trigger.getAttribute('aria-controls'))).toBeInTheDocument();
  });

  it('Esc yopadi va fokus trigger ga qaytadi', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    await user.click(trigger);
    await user.tab(); // panel ichiga (Profil linki)
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Profil' })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('tashqariga bosish yopadi', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'tashqaridagi tugma' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('Tab bilan paneldan chiqib ketilsa yopiladi (fokus o‘g‘irlanmaydi)', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    await user.click(trigger);
    await user.tab(); // Profil
    await user.tab(); // Chiqish
    await user.tab(); // panel tashqarisi
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'tashqaridagi tugma' })).toHaveFocus();
  });

  it('Shift+Tab bilan trigger dan oldinga chiqilsa ham yopiladi', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    await user.click(trigger);
    await user.tab({ shift: true });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('"Profil" linki bosilganda menyu yopiladi', async () => {
    const user = userEvent.setup();
    withAuth(<Navbar />);
    const trigger = screen.getByRole('button', { name: /foydalanuvchi menyusi/i });
    await user.click(trigger);
    await user.click(screen.getByRole('link', { name: 'Profil' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('Chiqish: bosilgach loading holati va ikki marta bosishdan himoya (logout bir marta chaqiriladi)', async () => {
    const user = userEvent.setup();
    const d = deferred();
    const logout = vi.fn(() => d.promise);
    withAuth(<Navbar />, { logout });
    await user.click(screen.getByRole('button', { name: /foydalanuvchi menyusi/i }));
    const btn = screen.getByRole('button', { name: 'Chiqish' });
    await user.click(btn);
    const busy = await screen.findByRole('button', { name: /chiqilmoqda/i });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await user.click(busy);
    fireClick(busy);
    expect(logout).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Chiqish' })).toBeEnabled());
  });
});

function fireClick(el) {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('Sidebar: mobil drawer', () => {
  it('ochiq/yopiq holat klassi, Esc yopadi, havola bosilganda yopiladi, yopish tugmasi ishlaydi', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender, auth } = withAuth(<Sidebar id="s" open={false} onClose={onClose} />);
    const aside = document.getElementById('s');
    expect(aside).not.toHaveClass('is-open');

    // yopiq paytda Esc ishlamaydi
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <MemoryRouter>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <Sidebar id="s" open onClose={onClose} />
          </AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(document.getElementById('s')).toHaveClass('is-open');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Menyuni yopish' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('link', { name: /foydalanuvchilar/i }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('overlay bosilganda yopiladi; admin menyusi elementlari rolga mos', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    withAuth(<Sidebar id="s" open onClose={onClose} />);
    await user.click(document.querySelector('.sidebar-overlay'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /fanlar/i })).toBeInTheDocument();
  });

  it('burger tugmasi: aria-expanded va aria-controls (AppLayout)', async () => {
    const user = userEvent.setup();
    withAuth(<AppLayout />);
    const burger = screen.getByRole('button', { name: /menyuni ochish/i });
    expect(burger).toHaveAttribute('aria-expanded', 'false');
    expect(burger).toHaveAttribute('aria-controls', 'app-sidebar');
    await user.click(burger);
    expect(burger).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('app-sidebar')).toHaveClass('is-open');
    await user.keyboard('{Escape}');
    expect(burger).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('ThemeContext / ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('default dark; almashtirganda data-theme va localStorage yangilanadi; qayta bosilsa dark', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    await user.click(screen.getByRole('button', { name: "Yorug' rejimga o'tish" }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('bm_theme')).toBe('light');
    await user.click(screen.getByRole('button', { name: "Qorong'i rejimga o'tish" }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('bm_theme')).toBe('dark');
  });

  it('saqlangan "light" tanlovi tiklanadi', () => {
    localStorage.setItem('bm_theme', 'light');
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(screen.getByRole('button', { name: "Qorong'i rejimga o'tish" })).toBeInTheDocument();
  });

  it('noto‘g‘ri saqlangan qiymat -> dark; tizim prefers-color-scheme ga bog‘lanmagan', () => {
    localStorage.setItem('bm_theme', 'rainbow');
    window.matchMedia = (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('localStorage ishlamasa ham ilova yiqilmaydi', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    await user.click(screen.getByRole('button', { name: "Yorug' rejimga o'tish" }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    spy.mockRestore();
    setSpy.mockRestore();
  });
});

describe('AppLayout: SPA fokus boshqaruvi', () => {
  it('birinchi yuklashda fokus main ga ko‘chmaydi; marshrut almashganda ko‘chadi; query o‘zgarishida emas', async () => {
    const { MemoryRouter: Router, Link, Route, Routes } = await import('react-router-dom');
    const auth = { user: makeUser('admin', { username: 'adm' }), loading: false, logout: vi.fn(), setUser: vi.fn() };
    const user = userEvent.setup();
    render(
      <Router initialEntries={['/a']}>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route
                  path="/a"
                  element={
                    <>
                      <Link to="/b">B ga</Link>
                      <Link to="/a?x=1">filtr</Link>
                    </>
                  }
                />
                <Route path="/b" element={<h1>B sahifa</h1>} />
              </Route>
            </Routes>
          </AuthContext.Provider>
        </ThemeProvider>
      </Router>,
    );
    const main = screen.getByRole('main');
    expect(main).not.toHaveFocus();

    await user.click(screen.getByRole('link', { name: 'filtr' }));
    expect(main).not.toHaveFocus();

    await user.click(screen.getByRole('link', { name: 'B ga' }));
    expect(await screen.findByRole('heading', { name: 'B sahifa' })).toBeInTheDocument();
    expect(main).toHaveFocus();
  });
});
