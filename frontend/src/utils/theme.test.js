import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MODE, DEFAULT_SCHEME, SCHEMES, THEME_COLORS, applyTheme, normalizeMode, normalizeScheme, readStoredScheme, resolveTheme, writeStoredScheme } from './theme';

describe('theme util', () => {
  it("normalizeMode: auto/light/dark o'zgarmaydi, qolgani (bo'sh ham) -> dark (NFR-2 default)", () => {
    expect(DEFAULT_MODE).toBe('dark');
    expect(['auto', 'light', 'dark', 'x', null, undefined, ''].map(normalizeMode)).toEqual(['auto', 'light', 'dark', 'dark', 'dark', 'dark', 'dark']);
  });
  it('resolveTheme', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
  });
  it("normalizeScheme: faqat blue/emerald/rose, qolgani (va bo'sh) -> blue (standart)", () => {
    expect(SCHEMES).toEqual(['blue', 'emerald', 'rose']);
    expect(DEFAULT_SCHEME).toBe('blue');
    expect(['blue', 'emerald', 'rose', 'pink', 'BLUE', null, undefined, ''].map(normalizeScheme)).toEqual(['blue', 'emerald', 'rose', 'blue', 'blue', 'blue', 'blue', 'blue']);
  });
  it("readStoredScheme/writeStoredScheme: kalit bm_scheme; kalit yo'q -> blue; storage xatosi -> blue, yozish yiqilmaydi", () => {
    localStorage.clear();
    expect(readStoredScheme()).toBe('blue');
    writeStoredScheme('emerald');
    expect(localStorage.getItem('bm_scheme')).toBe('emerald');
    expect(readStoredScheme()).toBe('emerald');
    localStorage.setItem('bm_scheme', 'neon');
    expect(readStoredScheme()).toBe('blue');
    const g = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const p = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStoredScheme()).toBe('blue');
    expect(() => writeStoredScheme('rose')).not.toThrow();
    g.mockRestore();
    p.mockRestore();
  });
  it("THEME_COLORS[sxema][rejim]: 3 x 2 HEX", () => {
    for (const s of SCHEMES) for (const m of ['light', 'dark']) expect(THEME_COLORS[s][m]).toMatch(/^#[0-9a-f]{6}$/);
    expect(THEME_COLORS.rose).toEqual({ dark: '#1d0f1f', light: '#fff7fa' });
  });
  it("applyTheme: data-scheme va theme-color sxema/rejimga mos; noma'lum sxema -> blue", () => {
    document.head.innerHTML = '<meta name="color-scheme" content="dark light"><meta name="theme-color" content="x" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="x" media="(prefers-color-scheme: light)">';
    const colors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
    applyTheme('auto', 'dark', 'emerald');
    expect(document.documentElement).toHaveAttribute('data-scheme', 'emerald');
    expect(colors()).toEqual([THEME_COLORS.emerald.dark, THEME_COLORS.emerald.light]);
    applyTheme('light', 'light', 'rose');
    expect(colors()).toEqual([THEME_COLORS.rose.light, THEME_COLORS.rose.light]);
    applyTheme('auto', 'light', 'zzz');
    expect(document.documentElement).toHaveAttribute('data-scheme', 'blue');
  });
  it("applyTheme: meta bo'lmasa ham yiqilmaydi", () => {
    document.head.innerHTML = '';
    expect(() => applyTheme('auto', 'dark')).not.toThrow();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});

// public/theme-init.js — alohida (CSP: tashqi sinxron skript); ThemeContext bilan bir xil qoidalarni takrorlaydi.
describe("public/theme-init.js (birinchi paint'dan oldin)", () => {
  const code = fs.readFileSync(path.resolve(__dirname, '../../public/theme-init.js'), 'utf8');
  const original = window.matchMedia;
  const run = () => new Function(code)();
  const setSystem = (dark) => {
    window.matchMedia = (q) => ({ matches: /dark/.test(q) ? dark : !dark });
  };
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.head.innerHTML = `<meta name="color-scheme" content="dark light">
      <meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">
      <meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">`;
    document.documentElement.removeAttribute('data-scheme');
  });
  afterEach(() => {
    window.matchMedia = original;
  });
  const theme = () => document.documentElement.getAttribute('data-theme');

  it("saqlangan qiymat yo'q -> dark (tizim yorug' bo'lsa ham); meta dark ga moslashadi", () => {
    setSystem(false);
    run();
    expect(theme()).toBe('dark');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('dark');
    expect(metaColors()).toEqual([THEME_COLORS.blue.dark, THEME_COLORS.blue.dark]);
    setSystem(true);
    run();
    expect(theme()).toBe('dark');
  });
  it("saqlangan 'auto' o'zgarmaydi -> tizim; color-scheme 'dark light'", () => {
    localStorage.setItem('bm_theme', 'auto');
    setSystem(false);
    run();
    expect(theme()).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('dark light');
    expect(metaColors()).toEqual([THEME_COLORS.blue.dark, THEME_COLORS.blue.light]);
    setSystem(true);
    run();
    expect(theme()).toBe('dark');
  });
  it('eski light/dark aniq tanlov; meta moslashadi', () => {
    setSystem(true);
    localStorage.setItem('bm_theme', 'light');
    run();
    expect(theme()).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('light');
    expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual([THEME_COLORS.blue.light, THEME_COLORS.blue.light]);
  });
  const scheme = () => document.documentElement.getAttribute('data-scheme');
  const metaColors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
  it("bm_scheme yo'q (yoki noma'lum) -> data-scheme=blue; eski bm_theme mode saqlanadi (migratsiya)", () => {
    setSystem(false);
    localStorage.setItem('bm_theme', 'dark'); // eski foydalanuvchi: faqat mode saqlangan
    run();
    expect(theme()).toBe('dark');
    expect(scheme()).toBe('blue');
    expect(metaColors()).toEqual([THEME_COLORS.blue.dark, THEME_COLORS.blue.dark]);
    localStorage.setItem('bm_scheme', 'neon');
    run();
    expect(scheme()).toBe('blue');
  });
  it("data-scheme erta qo'yiladi va theme-color sxema+rejimga mos (auto da har biri o'z rangida)", () => {
    setSystem(true);
    localStorage.setItem('bm_scheme', 'emerald');
    localStorage.setItem('bm_theme', 'auto');
    run();
    expect(scheme()).toBe('emerald');
    expect(theme()).toBe('dark');
    expect(metaColors()).toEqual([THEME_COLORS.emerald.dark, THEME_COLORS.emerald.light]);
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('dark light');
    localStorage.setItem('bm_scheme', 'rose');
    localStorage.setItem('bm_theme', 'light');
    run();
    expect(scheme()).toBe('rose');
    expect(metaColors()).toEqual([THEME_COLORS.rose.light, THEME_COLORS.rose.light]);
  });
  it("storage xatosi -> blue + dark (default)", () => {
    setSystem(false);
    const orig = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error('blocked');
    };
    try {
      run();
      expect(scheme()).toBe('blue');
      expect(theme()).toBe('dark');
    } finally {
      Storage.prototype.getItem = orig;
    }
  });
  it("noto'g'ri qiymat -> dark; auto + matchMedia yo'q yoki storage xatosi -> dark", () => {
    setSystem(false);
    localStorage.setItem('bm_theme', 'zzz');
    run();
    expect(theme()).toBe('dark');
    localStorage.setItem('bm_theme', 'auto');
    run();
    expect(theme()).toBe('light');
    window.matchMedia = undefined;
    run();
    expect(theme()).toBe('dark');
    const orig = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error('blocked');
    };
    try {
      run();
      expect(theme()).toBe('dark');
    } finally {
      Storage.prototype.getItem = orig;
    }
  });
});
