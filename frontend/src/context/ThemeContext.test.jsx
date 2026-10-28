import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from '../components/layout/ThemeToggle';
import ThemeRadioGroup from '../components/layout/ThemeRadioGroup';
import SchemeRadioGroup from '../components/layout/SchemeRadioGroup';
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
function SchemeProbe() {
  const { scheme, setScheme } = useTheme();
  return (
    <>
      <output data-testid="scheme">{scheme}</output>
      <button onClick={() => setScheme('emerald')}>zumrad</button>
      <button onClick={() => setScheme('nonsense')}>nomalum</button>
    </>
  );
}
const probe = () => screen.getByTestId('probe').textContent;

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-theme');
  html.removeAttribute('data-scheme');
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
    expect(colors()).toEqual([THEME_COLORS.blue.dark, THEME_COLORS.blue.dark]);
    await user.click(screen.getByRole('button', { name: "Mavzu: Qorong'i, Ko'k-oltin" }));
    await user.click(screen.getByRole('radio', { name: /yorug'/i }));
    expect(scheme()).toBe('light');
    expect(colors()).toEqual([THEME_COLORS.blue.light, THEME_COLORS.blue.light]);
    await user.click(screen.getByRole('radio', { name: /avto/i }));
    expect(scheme()).toBe('dark light');
    expect(colors()).toEqual([THEME_COLORS.blue.dark, THEME_COLORS.blue.light]);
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
  it("tugma joriy holat va sxemani matn bilan aytadi, aria-expanded; 'Rejim' radiogroup 3 ta radio; tanlash saqlanadi", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    const { container } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const btn = screen.getByRole('button', { name: "Mavzu: Qorong'i, Ko'k-oltin" });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    await user.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    const group = screen.getByRole('radiogroup', { name: 'Rejim' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['auto', 'light', 'dark']);
    expect(screen.getByRole('radiogroup', { name: 'Rang sxemasi' })).toBeInTheDocument();
    expect(radios[2]).toBeChecked(); // default = Qorong'i; Avto va Yorug' tanlash uchun mavjud
    expect(within(group).getByText("Qorong'i")).toBeInTheDocument(); // matnli yorliq: rangga tayanmaydi
    await user.click(radios[1]);
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(screen.getByRole('button', { name: "Mavzu: Yorug', Ko'k-oltin" })).toBeInTheDocument();
    await user.click(radios[0]);
    expect(localStorage.getItem('bm_theme')).toBe('auto');
    expect(screen.getByRole('button', { name: "Mavzu: Avto, Ko'k-oltin" })).toBeInTheDocument();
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
    const btn = screen.getByRole('button', { name: "Mavzu: Avto, Ko'k-oltin" });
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

describe('ThemeProvider: rang sxemasi (Bosqich 15)', () => {
  const scheme = () => screen.getByTestId('scheme').textContent;
  const renderBoth = () =>
    render(
      <ThemeProvider>
        <Probe />
        <SchemeProbe />
      </ThemeProvider>,
    );

  it("default = blue (standart): sxema kaliti yo'q; <html data-scheme>; hech narsa saqlanmaydi", () => {
    mockSystem(false);
    renderBoth();
    expect(scheme()).toBe('blue');
    expect(html).toHaveAttribute('data-scheme', 'blue');
    expect(localStorage.getItem('bm_scheme')).toBeNull();
  });

  it('migratsiya: eski foydalanuvchi (faqat bm_theme=dark) -> rejim saqlanadi, sxema blue', () => {
    mockSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    renderBoth();
    expect(probe()).toBe('dark/dark/true');
    expect(scheme()).toBe('blue');
  });

  it("saqlangan sxema o'qiladi; noma'lum qiymat -> blue", () => {
    mockSystem(false);
    localStorage.setItem('bm_scheme', 'rose');
    const { unmount } = renderBoth();
    expect(scheme()).toBe('rose');
    expect(html).toHaveAttribute('data-scheme', 'rose');
    unmount();
    localStorage.setItem('bm_scheme', 'purple-haze');
    renderBoth();
    expect(scheme()).toBe('blue');
  });

  it("setScheme: saqlaydi (bm_scheme), <html> va theme-color yangilanadi; noma'lum qiymat blue ga tushadi", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    renderBoth();
    await user.click(screen.getByText('zumrad'));
    expect(scheme()).toBe('emerald');
    expect(localStorage.getItem('bm_scheme')).toBe('emerald');
    expect(html).toHaveAttribute('data-scheme', 'emerald');
    expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual([THEME_COLORS.emerald.dark, THEME_COLORS.emerald.dark]);
    await user.click(screen.getByText('nomalum'));
    expect(scheme()).toBe('blue');
    expect(localStorage.getItem('bm_scheme')).toBe('blue');
  });

  it("rejimdan MUSTAQIL: sxema o'zgarishi rejimni o'zgartirmaydi va aksincha", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    function Both() {
      const { setMode, setScheme } = useTheme();
      return (
        <>
          <button onClick={() => setMode('light')}>yorug</button>
          <button onClick={() => setScheme('rose')}>pushti</button>
        </>
      );
    }
    render(
      <ThemeProvider>
        <Probe />
        <SchemeProbe />
        <Both />
      </ThemeProvider>,
    );
    expect(probe()).toBe('dark/dark/true');
    await user.click(screen.getByText('pushti'));
    expect(probe()).toBe('dark/dark/true');
    expect(localStorage.getItem('bm_theme')).toBeNull();
    await user.click(screen.getByText('yorug'));
    expect(scheme()).toBe('rose');
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(html).toHaveAttribute('data-theme', 'light');
    expect(html).toHaveAttribute('data-scheme', 'rose');
  });

  it('localStorage xatosi: yiqilmaydi, sxema shu sessiyada ishlaydi (default blue)', async () => {
    mockSystem(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = userEvent.setup();
    renderBoth();
    expect(scheme()).toBe('blue');
    await user.click(screen.getByText('zumrad'));
    expect(scheme()).toBe('emerald');
    expect(html).toHaveAttribute('data-scheme', 'emerald');
  });

  it("boshqa tabda sxema o'zgarsa (storage hodisasi) shu tab ham mos keladi; begona kalit e'tiborsiz", () => {
    mockSystem(true);
    renderBoth();
    localStorage.setItem('bm_scheme', 'emerald');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'x' }));
    });
    expect(scheme()).toBe('blue');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bm_scheme', newValue: 'emerald' }));
    });
    expect(scheme()).toBe('emerald');
    expect(html).toHaveAttribute('data-scheme', 'emerald');
    expect(probe()).toBe('dark/dark/true'); // rejim tegilmagan
    act(() => {
      localStorage.clear();
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(scheme()).toBe('blue'); // storage.clear() -> standart
  });
});

describe('SchemeRadioGroup / ThemeToggle: sxema tanlagich a11y', () => {
  it("radiogroup 'Rang sxemasi': 3 ta radio, MATN nomlari (rangga tayanmaydi), tanlash saqlanadi, axe 0", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    const { container } = render(
      <ThemeProvider>
        <SchemeRadioGroup />
      </ThemeProvider>,
    );
    const group = screen.getByRole('radiogroup', { name: 'Rang sxemasi' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['blue', 'emerald', 'rose']);
    expect(radios[0]).toBeChecked();
    for (const label of ["Ko'k-oltin", 'Zumrad', 'Pushti gul']) expect(within(group).getByText(label)).toBeInTheDocument();
    await user.click(radios[2]);
    expect(localStorage.getItem('bm_scheme')).toBe('rose');
    expect(radios[2]).toBeChecked();
    const violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it("klaviatura: strelka bilan sxema almashadi (guruh ichida), rejim o'zgarmaydi", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
        <SchemeRadioGroup />
      </ThemeProvider>,
    );
    screen.getByRole('radio', { name: /ko'k-oltin/i }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /zumrad/i })).toBeChecked();
    expect(html).toHaveAttribute('data-scheme', 'emerald');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /pushti gul/i })).toBeChecked();
    expect(probe()).toBe('dark/dark/true');
  });

  it("Navbar tugmasi sxemani ham aytadi; panelda ikki bo'lim (Rejim + Rang sxemasi) va tanlov tugma nomini yangilaydi", async () => {
    mockSystem(false);
    localStorage.setItem('bm_scheme', 'emerald');
    localStorage.setItem('bm_theme', 'auto');
    const user = userEvent.setup();
    const { container } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const btn = screen.getByRole('button', { name: 'Mavzu: Avto, Zumrad' });
    await user.click(btn);
    const headings = screen.getAllByRole('radiogroup').map((g) => document.getElementById(g.getAttribute('aria-labelledby')).textContent);
    expect(headings).toEqual(['Rejim', 'Rang sxemasi']);
    await user.click(screen.getByRole('radio', { name: /pushti gul/i }));
    expect(screen.getByRole('button', { name: 'Mavzu: Avto, Pushti gul' })).toBeInTheDocument();
    const violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
