import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OfflineBanner from './OfflineBanner';
import AppLayout from '../layout/AppLayout';
import AuthLayout from '../../pages/auth/AuthLayout';
import { AuthContext } from '../../context/auth-context';
import { ThemeProvider } from '../../context/ThemeContext';
import { axeViolations, formatViolations } from '../../test/axe';
import { makeUser } from '../../test/renderApp';

let online;
const goOffline = async () => {
  online = false;
  await act(async () => window.dispatchEvent(new Event('offline')));
};
const goOnline = async () => {
  online = true;
  await act(async () => window.dispatchEvent(new Event('online')));
};

beforeEach(() => {
  vi.useFakeTimers();
  online = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('OfflineBanner', () => {
  it('onlayn: jonli hudud mavjud, lekin bo‘sh', () => {
    render(<OfflineBanner />);
    const live = screen.getByRole('status');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toBeEmptyDOMElement();
  });

  it('offline hodisasi: xabar chiqadi; online: "Aloqa tiklandi" 3 s dan keyin yo‘qoladi', async () => {
    render(<OfflineBanner />);
    await goOffline();
    expect(screen.getByRole('status')).toHaveTextContent("Internet aloqasi yo'q — o'zgarishlar saqlanmasligi mumkin");
    await goOnline();
    expect(screen.getByRole('status')).toHaveTextContent('Aloqa tiklandi');
    expect(screen.getByRole('status')).not.toHaveTextContent('Internet aloqasi yo');
    await act(async () => vi.advanceTimersByTime(2999));
    expect(screen.getByRole('status')).toHaveTextContent('Aloqa tiklandi');
    await act(async () => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('boshida oflayn bo‘lsa darhol ko‘rsatadi', () => {
    online = false;
    render(<OfflineBanner />);
    expect(screen.getByRole('status')).toHaveTextContent("Internet aloqasi yo'q");
  });

  it('oflayn bo‘lmagan holda "online" hodisasi "tiklandi" ko‘rsatmaydi', async () => {
    render(<OfflineBanner />);
    await goOnline();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('tiklandi ko‘rinib turganda yana oflayn bo‘lsa — oflayn xabari, "tiklandi" ketadi', async () => {
    render(<OfflineBanner />);
    await goOffline();
    await goOnline();
    await goOffline();
    expect(screen.getByRole('status')).toHaveTextContent("Internet aloqasi yo'q");
    expect(screen.getByRole('status')).not.toHaveTextContent('Aloqa tiklandi');
    await act(async () => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('status')).toHaveTextContent("Internet aloqasi yo'q"); // eski taymer o‘chirib tashlandi
  });
});

describe('banner joylashuvi', () => {
  it('AppLayout (asosiy qism tepasida, Navbar tagida yopishqoq) va auth layout da bor', async () => {
    const auth = { user: makeUser('admin', { username: 'adm' }), loading: false, logout: vi.fn(), setUser: vi.fn(), refreshUser: vi.fn() };
    const { unmount } = render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <AppLayout />
          </AuthContext.Provider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    await goOffline();
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent("Internet aloqasi yo'q");
    expect(banner.parentElement).toHaveClass('app-main');
    expect(screen.getByRole('banner')).not.toContainElement(banner);
    unmount();

    online = true;
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AuthLayout title="Kirish">
            <p>forma</p>
          </AuthLayout>
        </ThemeProvider>
      </MemoryRouter>,
    );
    await goOffline();
    expect(screen.getByRole('status')).toHaveTextContent("Internet aloqasi yo'q");
  });

  it('a11y (axe): oflayn va tiklandi holatlari', async () => {
    vi.useRealTimers();
    render(<OfflineBanner />);
    await goOffline();
    let v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
    await goOnline();
    v = await axeViolations();
    expect(v, formatViolations(v)).toEqual([]);
  });
});
