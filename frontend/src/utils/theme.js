// Tema mantig'i (ThemeContext va public/theme-init.js bilan bir xil qoidalar — o'zgartirsangiz IKKALASINI yangilang).
//
// Ikki MUSTAQIL o'q:
//  1) Rejim:
//     mode  (foydalanuvchi tanlovi, localStorage `bm_theme`): 'auto' | 'light' | 'dark'. Default — 'dark' (NFR-2: dark default; 'auto' foydalanuvchi qo'lda tanlaydi).
//     theme (haqiqiy ko'rinish, <html data-theme>):           'light' | 'dark'. 'auto' da tizim (prefers-color-scheme) belgilaydi.
//     Migratsiya: eski versiyada `bm_theme` faqat 'light' | 'dark' edi — ular O'ZGARMAY saqlanadi. Bo'sh/noma'lum -> 'dark'; saqlangan 'auto' o'zgarmaydi.
//  2) Rang sxemasi (Bosqich 15; localStorage `bm_scheme`, <html data-scheme>): 'blue' | 'emerald' | 'rose'.
//     Default va noma'lum/bo'sh qiymat -> 'blue' (xalqaro neytral standart). Mavjud foydalanuvchining eski pushti ko'rinishi
//     ATAYIN saqlanmaydi: sxema kaliti yo'q = 'blue'; pushtini Profil/Navbar'dan tanlash mumkin.
import { lazyLabels } from '../i18n/core';

export const THEME_KEY = 'bm_theme';
export const SCHEME_KEY = 'bm_scheme';
export const THEME_MODES = Object.freeze(['auto', 'light', 'dark']);
export const DEFAULT_MODE = 'dark';
export const SCHEMES = Object.freeze(['blue', 'emerald', 'rose']);
export const DEFAULT_SCHEME = 'blue';
export const DARK_QUERY = '(prefers-color-scheme: dark)';
// <meta name="theme-color">: sxema x rejim. Qiymat = shu sxema/rejimdagi --bg (styles/index.css bilan bir xil bo'lishi shart; test: tokens.test.js).
export const THEME_COLORS = Object.freeze({
  blue: Object.freeze({ dark: '#0b1220', light: '#f6f8fc' }),
  emerald: Object.freeze({ dark: '#08181a', light: '#f2f8f6' }),
  rose: Object.freeze({ dark: '#1d0f1f', light: '#fff7fa' }),
});

// Yorliqlar tarjima kalitlaridan (layout.theme.mode.* / layout.theme.scheme.*), o'qilganda joriy tilda.
export const MODE_LABELS = lazyLabels('layout.theme.mode', ['auto', 'light', 'dark']);
export const SCHEME_LABELS = lazyLabels('layout.theme.scheme', ['blue', 'emerald', 'rose']);

export function normalizeMode(value) {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : DEFAULT_MODE;
}

export function normalizeScheme(value) {
  return SCHEMES.includes(value) ? value : DEFAULT_SCHEME;
}

export function readStoredMode() {
  try {
    return normalizeMode(localStorage.getItem(THEME_KEY));
  } catch {
    return DEFAULT_MODE;
  }
}

export function writeStoredMode(mode) {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* storage mavjud emas (private rejim va h.k.) — tanlov faqat shu sessiyada */
  }
}

export function readStoredScheme() {
  try {
    return normalizeScheme(localStorage.getItem(SCHEME_KEY));
  } catch {
    return DEFAULT_SCHEME;
  }
}

export function writeStoredScheme(scheme) {
  try {
    localStorage.setItem(SCHEME_KEY, scheme);
  } catch {
    /* storage mavjud emas — tanlov faqat shu sessiyada */
  }
}

/** Tizim qorong'i rejimdami (matchMedia yo'q yoki xato bersa — qorong'i: loyihaning avvalgi default'i). */
export function systemPrefersDark() {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !!window.matchMedia(DARK_QUERY).matches;
  } catch {
    return true;
  }
}

export function resolveTheme(mode, systemDark = systemPrefersDark()) {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return systemDark ? 'dark' : 'light';
}

/**
 * <html data-theme> + <html data-scheme> va brauzer meta'larini yangilaydi.
 *  - color-scheme meta: 'auto' da "dark light"; aniq tanlovda (default 'dark' ham) faqat o'sha.
 *  - theme-color meta'lar (media bilan): 'auto' da har biri o'z rangida; aniq tanlovda ikkalasi tanlangan rangda
 *    (aks holda tizim boshqa temada bo'lsa manzil paneli noto'g'ri rangda qolardi). Rang sxemaga ham bog'liq (THEME_COLORS).
 */
export function applyTheme(mode, theme, scheme = DEFAULT_SCHEME, doc = document) {
  const root = doc.documentElement;
  const sch = normalizeScheme(scheme);
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-scheme', sch);
  const meta = doc.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', mode === 'auto' ? 'dark light' : mode);
  doc.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') || '';
    const own = /dark/.test(media) ? 'dark' : 'light';
    m.setAttribute('content', THEME_COLORS[sch][mode === 'auto' ? own : theme]);
  });
}
