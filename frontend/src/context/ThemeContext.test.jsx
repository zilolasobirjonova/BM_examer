import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from '../components/layout/ThemeToggle';
import ThemeRadioGroup from '../components/layout/ThemeRadioGroup';
import { THEME_COLORS } from '../utils/theme';
import useTheme from '../hooks/useTheme';
import { axeViolations, formatViolations } from '../test/axe';
import { ThemeProvider } from './ThemeContext';

/** Tizim sozlamasi (prefers-color-scheme) emulyatsiyasi. */
function mockSystem(dark) {
  window.matchMedia = vi.fn((query) => ({
    matches: /dark/.test(query) ? dark : !dark,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const html = document.documentElement;
const originalMatchMedia = window.matchMedia;

function Probe() {
  const { mode, theme, isDark } = useTheme();
  return <output data-testid="probe">{`${mode}/${theme}/${isDark}`}</output>;
}
const probe = () => screen.getByTestId('probe').textContent;
const colors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
const scheme = () => document.querySelector('meta[name="color-scheme"]').content;
const wrap = (ui) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-theme');
  document.head.innerHTML = `
    <meta name="color-scheme" content="dark">
    <meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">
    <meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">`;
});
afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
});

describe('ThemeProvider: ikki holat', () => {
  it("birinchi kirishda boshlang'ich tema tizimdan (qorong'i -> dark, yorug' -> light); hech narsa saqlanmaydi", () => {
    mockSystem(true);
    const { unmount } = wrap(<Probe />);
    expect(probe()).toBe('dark/dark/true');
    expect(html).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('bm_theme')).toBeNull();
    unmount();
    mockSystem(false);
    wrap(<Probe />);
    expect(probe()).toBe('light/light/false');
    expect(html).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('bm_theme')).toBeNull();
  });

  it('saqlangan light/dark tizimga qaramaydi', () => {
    mockSystem(true);
    localStorage.setItem('bm_theme', 'light');
    const { unmount } = wrap(<Probe />);
    expect(probe()).toBe('light/light/false');
    unmount();
    mockSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    wrap(<Probe />);
    expect(probe()).toBe('dark/dark/true');
  });

  it("eski 'auto' va noma'lum qiymat xato bermaydi: tizim sozlamasiga tushadi (qiymatga tegilmaydi)", () => {
    for (const old of ['auto', 'rainbow', '']) {
      mockSystem(false);
      localStorage.setItem('bm_theme', old);
      const first = wrap(<Probe />);
      expect(probe()).toBe('light/light/false');
      expect(localStorage.getItem('bm_theme')).toBe(old);
      first.unmount();
      mockSystem(true);
      const second = wrap(<Probe />);
      expect(probe()).toBe('dark/dark/true');
      second.unmount();
    }
  });

  it("tizim keyin o'zgarsa tema o'zgarmaydi (Avto yo'q)", () => {
    mockSystem(true);
    wrap(<Probe />);
    mockSystem(false);
    expect(probe()).toBe('dark/dark/true');
  });

  it("matchMedia yo'q bo'lsa: dark", () => {
    window.matchMedia = undefined;
    wrap(<Probe />);
    expect(probe()).toBe('dark/dark/true');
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
    wrap(
      <>
        <Probe />
        <ThemeToggle />
      </>,
    );
    expect(probe()).toBe('light/light/false');
    await user.click(screen.getByRole('button'));
    expect(html).toHaveAttribute('data-theme', 'dark');
  });

  it("boshqa tabda o'zgarish (storage hodisasi) shu tabga o'tadi", () => {
    mockSystem(true);
    wrap(<Probe />);
    localStorage.setItem('bm_theme', 'light');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bm_theme', newValue: 'light' }));
    });
    expect(probe()).toBe('light/light/false');
  });

  it("context kalitlari: isDark, mode, setMode, theme, toggle (scheme yo'q)", () => {
    mockSystem(false);
    function Keys() {
      return <output data-testid="keys">{Object.keys(useTheme()).sort().join(',')}</output>;
    }
    wrap(<Keys />);
    expect(screen.getByTestId('keys').textContent).toBe('isDark,mode,setMode,theme,toggle');
  });

  it("eski bm_scheme e'tiborsiz: xato yo'q, data-scheme qo'yilmaydi, tegilmaydi", () => {
    mockSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    for (const old of ['rose', 'emerald']) {
      localStorage.setItem('bm_scheme', old);
      const { unmount } = wrap(<Probe />);
      expect(probe()).toBe('dark/dark/true');
      expect(html).not.toHaveAttribute('data-scheme');
      unmount();
    }
    expect(localStorage.getItem('bm_scheme')).toBe('emerald');
  });
});

describe('ThemeToggle: bitta ikonka tugma', () => {
  it('menyu ochilmaydi; bosilganda darhol almashadi, localStorage va meta yangilanadi', async () => {
    mockSystem(true);
    const user = userEvent.setup();
    wrap(<ThemeToggle />);
    expect(scheme()).toBe('dark');
    expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    await user.click(screen.getByRole('button', { name: "Yorug' rejimga o'tish" }));
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(html).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(scheme()).toBe('light');
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
    await user.click(screen.getByRole('button', { name: "Qorong'i rejimga o'tish" }));
    expect(html).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('bm_theme')).toBe('dark');
  });

  it("matnsiz ikonka (aria-label/title bor, ko'rinadigan matn yo'q), aria-expanded yo'q; axe toza", async () => {
    mockSystem(true);
    const { container } = wrap(<ThemeToggle />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('aria-label', "Yorug' rejimga o'tish");
    expect(btn).toHaveAttribute('title', "Yorug' rejimga o'tish");
    expect(btn).not.toHaveAttribute('aria-expanded');
    expect(btn.textContent).toBe('');
    expect(btn.querySelector('svg')).not.toBeNull();
    const violations = await axeViolations(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('klaviatura: Enter va Space almashtiradi', async () => {
    mockSystem(true);
    const user = userEvent.setup();
    wrap(<ThemeToggle />);
    await user.tab();
    expect(screen.getByRole('button')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(html).toHaveAttribute('data-theme', 'light');
    await user.keyboard(' ');
    expect(html).toHaveAttribute('data-theme', 'dark');
  });
});

describe('ThemeRadioGroup (Profil)', () => {
  it("faqat Yorug' va Qorong'i (Avto yo'q); tanlash saqlanadi va tugma bilan izchil", async () => {
    mockSystem(true);
    const user = userEvent.setup();
    wrap(
      <>
        <ThemeToggle />
        <ThemeRadioGroup />
      </>,
    );
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['light', 'dark']);
    expect(radios[1]).toBeChecked();
    await user.click(radios[0]);
    expect(localStorage.getItem('bm_theme')).toBe('light');
    expect(screen.getByRole('button', { name: "Qorong'i rejimga o'tish" })).toBeInTheDocument();
  });
});
