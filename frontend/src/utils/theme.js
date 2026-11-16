// Tema mantig'i (ThemeContext va public/theme-init.js bilan bir xil qoidalar — o'zgartirsangiz IKKALASINI yangilang).
//
// Rejim (yagona o'q; rang palitrasi bitta — ko'k-oltin, `index.css`):
//     mode  (foydalanuvchi tanlovi, localStorage `bm_theme`): 'auto' | 'light' | 'dark'. Default — 'dark' (NFR-2: dark default; 'auto' foydalanuvchi qo'lda tanlaydi).
//     theme (haqiqiy ko'rinish, <html data-theme>):           'light' | 'dark'. 'auto' da tizim (prefers-color-scheme) belgilaydi.
//     Migratsiya: eski versiyada `bm_theme` faqat 'light' | 'dark' edi — ular O'ZGARMAY saqlanadi. Bo'sh/noma'lum -> 'dark'; saqlangan 'auto' o'zgarmaydi.
//  Eski versiyalarda `bm_scheme` kaliti (rang sxemasi) bo'lgan: u endi O'QILMAYDI va e'tiborsiz qoldiriladi (palitra doim ko'k).
import { lazyLabels } from '../i18n/core';

export const THEME_KEY = 'bm_theme';
export const THEME_MODES = Object.freeze(['auto', 'light', 'dark']);
export const DEFAULT_MODE = 'dark';
export const DARK_QUERY = '(prefers-color-scheme: dark)';
// <meta name="theme-color">: rejim bo'yicha. Qiymat = shu rejimdagi --bg (styles/index.css bilan bir xil bo'lishi shart; test: tokens.test.js).
export const THEME_COLORS = Object.freeze({ dark: '#0b1220', light: '#f6f8fc' });

// Yorliqlar tarjima kalitlaridan (layout.theme.mode.*), o'qilganda joriy tilda.
export const MODE_LABELS = lazyLabels('layout.theme.mode', ['auto', 'light', 'dark']);

export function normalizeMode(value) {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : DEFAULT_MODE;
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
 * <html data-theme> va brauzer meta'larini yangilaydi.
 *  - color-scheme meta: 'auto' da "dark light"; aniq tanlovda (default 'dark' ham) faqat o'sha.
 *  - theme-color meta'lar (media bilan): 'auto' da har biri o'z rangida; aniq tanlovda ikkalasi tanlangan rangda
 *    (aks holda tizim boshqa temada bo'lsa manzil paneli noto'g'ri rangda qolardi).
 */
export function applyTheme(mode, theme, doc = document) {
  const root = doc.documentElement;
  root.setAttribute('data-theme', theme);
  const meta = doc.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', mode === 'auto' ? 'dark light' : mode);
  doc.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') || '';
    const own = /dark/.test(media) ? 'dark' : 'light';
    m.setAttribute('content', THEME_COLORS[mode === 'auto' ? own : theme]);
  });
}
