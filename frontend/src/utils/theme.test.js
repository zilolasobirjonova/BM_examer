import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as themeUtil from './theme';
import { THEME_COLORS, THEME_MODES, applyTheme, normalizeMode, oppositeTheme } from './theme';

describe('theme util', () => {
  it("THEME_MODES faqat light/dark (Avto yo'q)", () => {
    expect([...THEME_MODES]).toEqual(['light', 'dark']);
    expect(themeUtil.resolveTheme).toBeUndefined();
    expect(themeUtil.MODE_LABELS).toBeUndefined();
  });
  it("normalizeMode: light/dark o'zgarmaydi; auto/noma'lum/bo'sh -> tizim sozlamasi", () => {
    const vals = ['light', 'dark', 'auto', 'x', null, undefined, ''];
    expect(vals.map((v) => normalizeMode(v, true))).toEqual(['light', 'dark', 'dark', 'dark', 'dark', 'dark', 'dark']);
    expect(vals.map((v) => normalizeMode(v, false))).toEqual(['light', 'dark', 'light', 'light', 'light', 'light', 'light']);
  });
  it('oppositeTheme', () => {
    expect(oppositeTheme('dark')).toBe('light');
    expect(oppositeTheme('light')).toBe('dark');
  });
  it("rang sxemasi API'si yo'q (palitra bitta)", () => {
    for (const k of ['SCHEMES', 'DEFAULT_SCHEME', 'normalizeScheme', 'readStoredScheme', 'writeStoredScheme', 'SCHEME_KEY']) expect(themeUtil[k], k).toBeUndefined();
  });
  it("THEME_COLORS[rejim]: ko'k palitra --bg si", () => {
    expect(THEME_COLORS).toEqual({ dark: '#0b1220', light: '#f6f8fc' });
  });
  it("applyTheme: data-theme, color-scheme va ikkala theme-color tanlangan temada; data-scheme qo'yilmaydi", () => {
    document.head.innerHTML = '<meta name="color-scheme" content="dark"><meta name="theme-color" content="x" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="x" media="(prefers-color-scheme: light)">';
    document.documentElement.removeAttribute('data-scheme');
    const colors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
    applyTheme('dark');
    expect(document.documentElement).not.toHaveAttribute('data-scheme');
    expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    applyTheme('light');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('light');
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
  });
  it("applyTheme: meta bo'lmasa ham yiqilmaydi", () => {
    document.head.innerHTML = '';
    expect(() => applyTheme('dark')).not.toThrow();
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
  const theme = () => document.documentElement.getAttribute('data-theme');
  const metaColors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content);
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.head.innerHTML = `<meta name="color-scheme" content="dark">
      <meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">
      <meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">`;
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it("saqlangan qiymat yo'q -> tizim sozlamasi; meta moslashadi", () => {
    setSystem(false);
    run();
    expect(theme()).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('light');
    expect(metaColors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
    setSystem(true);
    run();
    expect(theme()).toBe('dark');
    expect(metaColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
  });
  it("saqlangan light/dark tizimga qaramaydi", () => {
    setSystem(true);
    localStorage.setItem('bm_theme', 'light');
    run();
    expect(theme()).toBe('light');
    expect(metaColors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
    setSystem(false);
    localStorage.setItem('bm_theme', 'dark');
    run();
    expect(theme()).toBe('dark');
  });
  it("eski 'auto' va noma'lum qiymat -> tizim sozlamasi (xatosiz)", () => {
    for (const old of ['auto', 'zzz', '']) {
      localStorage.setItem('bm_theme', old);
      setSystem(false);
      expect(run).not.toThrow();
      expect(theme()).toBe('light');
      setSystem(true);
      run();
      expect(theme()).toBe('dark');
    }
  });
  it("eski bm_scheme e'tiborsiz: xato yo'q, data-scheme qo'yilmaydi; bm_theme saqlanadi", () => {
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
  it("matchMedia yo'q yoki storage xatosi -> dark/tizim", () => {
    window.matchMedia = undefined;
    run();
    expect(theme()).toBe('dark');
    setSystem(false);
    const orig = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error('blocked');
    };
    try {
      run();
      expect(theme()).toBe('light');
    } finally {
      Storage.prototype.getItem = orig;
    }
  });
});
