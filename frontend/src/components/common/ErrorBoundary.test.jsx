import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';
import AppLayout from '../layout/AppLayout';
import { AuthContext } from '../../context/auth-context';
import { ThemeProvider } from '../../context/ThemeContext';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';
import { RELOAD_FLAG } from '../../utils/chunkReload';

let shouldThrow;
let thrown;
function Bomb() {
  if (shouldThrow) throw thrown;
  return <p>sahifa ishlayapti</p>;
}

let reload;
let originalLocation;
let consoleError;

beforeEach(() => {
  shouldThrow = true;
  thrown = new Error('portladi: maxfiy tafsilot');
  sessionStorage.clear();
  reload = vi.fn();
  originalLocation = window.location;
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, reload } });
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('ErrorBoundary: oddiy render xatosi', () => {
  it('fallback (role=alert, fokus unga), console.error ga yoziladi, dev da texnik tafsilot bor', async () => {
    render(
      <MemoryRouter>
        <ErrorBoundary variant="page">
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent("Nimadir noto'g'ri ketdi");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(consoleError.mock.calls.some((c) => String(c[0]).includes('[BM] Render xatosi'))).toBe(true);
    expect(screen.getByText('Texnik tafsilot (faqat dev)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bosh sahifa' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('prod rejimida texnik tafsilot ko‘rsatilmaydi', () => {
    vi.stubEnv('DEV', false);
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/Texnik tafsilot/)).toBeNull();
    expect(screen.queryByText(/maxfiy tafsilot/)).toBeNull();
  });

  it('"Qayta urinish" holatni tiklaydi (xato bartaraf bo‘lgan bo‘lsa kontent qaytadi)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(screen.getByText('sahifa ishlayapti')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('xato davom etsa "Qayta urinish" yana fallback ko‘rsatadi (osilib qolmaydi)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('Router tashqarisida (ildiz chegarasi) "Bosh sahifa" oddiy <a href="/">', () => {
    render(
      <ErrorBoundary variant="root">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('link', { name: 'Bosh sahifa' })).toHaveAttribute('href', '/');
  });

  it('resetKeys o‘zgarsa chegara avtomatik tiklanadi', () => {
    const tree = (key) => (
      <MemoryRouter>
        <ErrorBoundary resetKeys={[key]}>
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>
    );
    const { rerender } = render(tree('/a'));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    shouldThrow = false;
    rerender(tree('/a'));
    expect(screen.getByRole('alert')).toBeInTheDocument(); // kalit o‘zgarmadi
    rerender(tree('/b'));
    expect(screen.getByText('sahifa ishlayapti')).toBeInTheDocument();
  });

  it('a11y (axe)', async () => {
    render(
      <MemoryRouter>
        <ErrorBoundary variant="page">
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    const v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});

describe('ErrorBoundary: lazy chunk xatosi (deploy’dan keyin)', () => {
  beforeEach(() => {
    thrown = new TypeError('Failed to fetch dynamically imported module: http://x/assets/Page-abc.js');
  });

  it('"Ilova yangilangan" xabari + BIR marta avtomatik reload + bayroq', () => {
    render(
      <ErrorBoundary variant="root">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(RELOAD_FLAG)).toBeTruthy();
    expect(screen.getByRole('alert')).toHaveTextContent('Ilova yangilangan');
    expect(screen.getByRole('alert')).toHaveTextContent('Sahifa yangilanmoqda');
    expect(screen.queryByRole('button', { name: 'Qayta urinish' })).toBeNull();
  });

  it('reload’dan keyin ham xato bo‘lsa avtomatik reload QAYTA bo‘lmaydi (sikl yo‘q); qo‘lda tugma bor', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
    render(
      <ErrorBoundary variant="root">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Davom etish uchun sahifani yangilang');
    await user.click(screen.getByRole('button', { name: 'Sahifani yangilash' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('ErrorBoundary: imtihon varianti', () => {
  it('"Javoblaringiz saqlangan" matni, "Sahifani yangilash" (reload), "Bosh sahifa" yo‘q', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ErrorBoundary variant="exam">
          <Bomb />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Javoblaringiz saqlangan');
    expect(screen.queryByRole('link', { name: 'Bosh sahifa' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Sahifani yangilash' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('ErrorBoundary: marshrut darajasi (AppLayout ichida)', () => {
  function layoutTree() {
    const auth = { user: makeUser('admin', { username: 'adm' }), loading: false, logout: vi.fn(), setUser: vi.fn(), refreshUser: vi.fn() };
    return (
      <MemoryRouter initialEntries={['/boom']}>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/boom" element={<Bomb />} />
                <Route path="/admin/users" element={<h1>Xavfsiz sahifa</h1>} />
              </Route>
            </Routes>
          </AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>
    );
  }

  it('bitta sahifa yiqilsa Navbar va Sidebar qoladi; boshqa sahifaga o‘tilganda chegara tiklanadi', async () => {
    const user = userEvent.setup();
    render(layoutTree());
    expect(await screen.findByRole('alert')).toHaveTextContent("Nimadir noto'g'ri ketdi");
    expect(screen.getByRole('banner')).toBeInTheDocument(); // Navbar
    const sidebar = screen.getByRole('complementary', { name: 'Asosiy menyu' }); // Sidebar
    shouldThrow = false;
    await user.click(within(sidebar).getByRole('link', { name: 'Foydalanuvchilar' }));
    expect(await screen.findByRole('heading', { name: 'Xavfsiz sahifa' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
