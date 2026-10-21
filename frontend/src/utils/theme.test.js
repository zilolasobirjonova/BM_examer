import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyTheme, normalizeMode, resolveTheme } from './theme';

describe('theme util', () => {
  it('normalizeMode: faqat auto/light/dark, qolgani -> auto', () => {
    expect(['auto', 'light', 'dark', 'x', null, undefined, ''].map(normalizeMode)).toEqual(['auto', 'light', 'dark', 'auto', 'auto', 'auto', 'auto']);
  });
  it('resolveTheme', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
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
      <meta name="theme-color" content="#0b1020" media="(prefers-color-scheme: dark)">
      <meta name="theme-color" content="#f3f5ff" media="(prefers-color-scheme: light)">`;
  });
  afterEach(() => {
    window.matchMedia = original;
  });
  const theme = () => document.documentElement.getAttribute('data-theme');

  it("saqlangan qiymat yo'q -> tizim (auto)", () => {
    setSystem(false);
    run();
    expect(theme()).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]').content).toBe('dark light');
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
    expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual(['#f3f5ff', '#f3f5ff']);
  });
  it("noto'g'ri qiymat -> auto; matchMedia yo'q yoki storage xatosi -> dark", () => {
    setSystem(false);
    localStorage.setItem('bm_theme', 'zzz');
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
