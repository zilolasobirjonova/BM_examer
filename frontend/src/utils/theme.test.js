import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as themeUtil from './theme';
import { DEFAULT_MODE, THEME_COLORS, applyTheme, normalizeMode, resolveTheme } from './theme';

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
  it("rang sxemasi API'si yo'q (palitra bitta)", () => {
    for (const k of ['SCHEMES', 'DEFAULT_SCHEME', 'normalizeScheme', 'readStoredScheme', 'writeStoredScheme', 'SCHEME_KEY']) expect(themeUtil[k], k).toBeUndefined();
  });
  it("THEME_COLORS[rejim]: ko'k palitra --bg si", () => {
    expect(THEME_COLORS).toEqual({ dark: '#0b1220', light: '#f6f8fc' });
  });
  it("applyTheme: data-theme va theme-color rejimga mos; data-scheme qo'yilmaydi", () => {
    document.head.innerHTML = '<meta name="color-scheme" content="dark light"><meta name="theme-color" content="x" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="x" media="(prefers-color-scheme: light)">';
    document.documentElement.removeAttribute('data-scheme');
    const colors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
    applyTheme('auto', 'dark');
    expect(document.documentElement).not.toHaveAttribute('data-scheme');
    expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.light]);
    applyTheme('light', 'light');
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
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
    expect(metaColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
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
    expect(metaColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.light]);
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
    expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
  });
  const metaColors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
  it("eski bm_scheme (emerald/rose/noma'lum) e'tiborsiz: xato yo'q, data-scheme qo'yilmaydi, ko'k theme-color; bm_theme saqlanadi", () => {
    setSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    for (const old of ['rose', 'emerald', 'neon']) {
      localStorage.setItem('bm_scheme', old);
      expect(run).not.toThrow();
      expect(theme()).toBe('dark');
      expect(document.documentElement).not.toHaveAttribute('data-scheme');
      expect(metaColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    }
  });
  it("auto da har bir theme-color o'z rangida", () => {
    setSystem(true);
    localStorage.setItem('bm_theme', 'auto');
    run();
    expect(theme()).toBe('dark');
    expect(metaColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.light]);
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('dark light');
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
