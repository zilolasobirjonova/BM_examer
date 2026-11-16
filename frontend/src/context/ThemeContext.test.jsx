import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from '../components/layout/ThemeToggle';
import ThemeRadioGroup from '../components/layout/ThemeRadioGroup';
import { THEME_COLORS } from '../utils/theme';
import useTheme from '../hooks/useTheme';
import { axeViolations, formatViolations } from '../test/axe';
import { ThemeProvider } from './ThemeContext';

/** Boshqariladigan matchMedia: set(true|false) -> 'change' hodisasi. */
function mockSystem(initialDark) {
  let dark = initialDark;
  const listeners = new Set();
  window.matchMedia = vi.fn((query) => ({
    get matches() {
      return /dark/.test(query) ? dark : !dark;
    },
    media: query,
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
    addListener: (fn) => listeners.add(fn),
    removeListener: (fn) => listeners.delete(fn),
  }));
  return {
    set(next) {
      dark = next;
      act(() => listeners.forEach((fn) => fn({ matches: next })));
    },
    count: () => listeners.size,
  };
}

const html = document.documentElement;
const originalMatchMedia = window.matchMedia;

function Probe() {
  const { mode, theme, isDark } = useTheme();
  return <output data-testid="probe">{`${mode}/${theme}/${isDark}`}</output>;
}
const probe = () => screen.getByTestId('probe').textContent;

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-theme');
  document.head.innerHTML = `
    <meta name="color-scheme" content="dark light">
    <meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">
    <meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">`;
});
afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
});

describe('ThemeProvider: uch holat', () => {
  it("default = dark (NFR-2): tizim yorug' bo'lsa ham dark; hech narsa saqlanmaydi", () => {
    mockSystem(true);
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
    expect(html).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('bm_theme')).toBeNull();
    unmount();
    mockSystem(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
    expect(html).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('bm_theme')).toBeNull();
  });

  it("saqlangan 'auto' o'zgarmaydi: tizim qorong'i -> dark, yorug' -> light", () => {
    localStorage.setItem('bm_theme', 'auto');
    mockSystem(true);
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('auto/dark/true');
    unmount();
    mockSystem(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('auto/light/false');
    expect(html).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('bm_theme')).toBe('auto');
  });

  it("auto: tizim o'zgarishi jonli kuzatiladi; aniq tanlovda e'tiborsiz; unmount da tinglovchi olib tashlanadi", async () => {
    localStorage.setItem('bm_theme', 'auto');
    const sys = mockSystem(true);
    const user = userEvent.setup();
    function Setter() {
      const { setMode } = useTheme();
      return <button onClick={() => setMode('light')}>yorug</button>;
    }
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
        <Setter />
      </ThemeProvider>,
    );
    expect(html).toHaveAttribute('data-theme', 'dark');
    sys.set(false);
    expect(html).toHaveAttribute('data-theme', 'light');
    sys.set(true);
    expect(html).toHaveAttribute('data-theme', 'dark');
    await user.click(screen.getByText('yorug'));
    sys.set(true);
    expect(probe()).toBe('light/light/false');
    unmount();
    expect(sys.count()).toBe(0);
  });

  it('migratsiya: eski saqlangan light/dark aniq tanlov sifatida saqlanadi (tizimga qaramaydi)', () => {
    mockSystem(true);
    localStorage.setItem('bm_theme', 'light');
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('light/light/false');
    expect(localStorage.getItem('bm_theme')).toBe('light');
    unmount();
    mockSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
  });

  it("noto'g'ri qiymat -> dark (default), tizim yorug' bo'lsa ham", () => {
    mockSystem(false);
    localStorage.setItem('bm_theme', 'rainbow');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
  });

  it("meta: default dark da color-scheme 'dark' va theme-color ikkalasi dark; Avto da 'dark light' va har biri o'z rangida; Yorug'da moslashadi", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const scheme = () => document.querySelector('meta[name="color-scheme"]').content;
    const colors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
    expect(scheme()).toBe('dark');
    expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    await user.click(screen.getByRole('button', { name: "Mavzu: Qorong'i" }));
    await user.click(screen.getByRole('radio', { name: /yorug'/i }));
    expect(scheme()).toBe('light');
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
    await user.click(screen.getByRole('radio', { name: /avto/i }));
    expect(scheme()).toBe('dark light');
    expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.light]);
  });

  it("localStorage ishlamasa ham yiqilmaydi; tanlov shu sessiyada ishlaydi", async () => {
    mockSystem(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
        <ThemeRadioGroup />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
    await user.click(screen.getByRole('radio', { name: /yorug'/i }));
    expect(html).toHaveAttribute('data-theme', 'light');
  });

  it("matchMedia yo'q bo'lsa: default dark; saqlangan auto ham dark", () => {
    window.matchMedia = undefined;
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
    cleanup();
    localStorage.setItem('bm_theme', 'auto');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(probe()).toBe('auto/dark/true');
  });

  it("boshqa tabda o'zgarish (storage hodisasi) shu tabga o'tadi", () => {
    mockSystem(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    localStorage.setItem('bm_theme', 'light');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bm_theme', newValue: 'light' }));
    });
    expect(probe()).toBe('light/light/false');
  });
});

describe('ThemeToggle / ThemeRadioGroup: a11y', () => {
  it("tugma joriy rejimni matn bilan aytadi, aria-expanded; 'Rejim' radiogroup 3 ta radio; tanlash saqlanadi", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    const { container } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const btn = screen.getByRole('button', { name: "Mavzu: Qorong'i" });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    const group = screen.getByRole('radiogroup', { name: 'Rejim' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['auto', 'light', 'dark']);
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1); // rang palitrasi tanlovi yo'q, faqat rejim
    expect(radios[2]).toBeChecked(); // default = Qorong'i; Avto va Yorug' tanlash uchun mavjud
    expect(within(group).getByText("Qorong'i")).toBeInTheDocument(); // matnli yorliq: rangga tayanmaydi
    await user.click(radios[1]);
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(screen.getByRole('button', { name: "Mavzu: Yorug'" })).toBeInTheDocument();
    await user.click(radios[0]);
    expect(localStorage.getItem('bm_theme')).toBe('auto');
    expect(screen.getByRole('button', { name: "Mavzu: Avto" })).toBeInTheDocument();
    const violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('klaviatura: strelka bilan guruhda almashadi; Esc yopadi va fokus tugmaga qaytadi', async () => {
    localStorage.setItem('bm_theme', 'auto');
    mockSystem(false);
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const btn = screen.getByRole('button', { name: "Mavzu: Avto" });
    await user.click(btn);
    screen.getByRole('radio', { name: /avto/i }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /yorug'/i })).toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(btn).toHaveFocus();
  });
});

describe("ThemeProvider: yagona ko'k palitra", () => {
  it("eski bm_scheme qiymati (rose/emerald/noma'lum) e'tiborsiz: xato yo'q, data-scheme qo'yilmaydi, rejim saqlanadi", () => {
    mockSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    for (const old of ['rose', 'emerald', 'purple-haze']) {
      localStorage.setItem('bm_scheme', old);
      const { unmount } = render(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      );
      expect(probe()).toBe('dark/dark/true');
      expect(html).not.toHaveAttribute('data-scheme');
      expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
      unmount();
    }
    expect(localStorage.getItem('bm_scheme')).toBe('purple-haze'); // tegilmaydi
  });

  it("context'da scheme/setScheme yo'q", () => {
    mockSystem(false);
    function Keys() {
      return <output data-testid="keys">{Object.keys(useTheme()).sort().join(',')}</output>;
    }
    render(
      <ThemeProvider>
        <Keys />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('keys').textContent).toBe('isDark,mode,setMode,theme');
  });
});
