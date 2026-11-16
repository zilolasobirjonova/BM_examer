// Tema mantig'i (ThemeContext va public/theme-init.js bilan bir xil qoidalar — o'zgartirsangiz IKKALASINI yangilang).
//
// Ikki holat (rang palitrasi bitta — ko'k-oltin, `index.css`):
//     mode = theme = 'light' | 'dark'  (<html data-theme>; foydalanuvchi tanlovi localStorage `bm_theme` da).
//     Birinchi kirishda (saqlangan qiymat yo'q) boshlang'ich qiymat tizim sozlamasidan (prefers-color-scheme) olinadi — bir martalik, saqlanmaydi.
//     Migratsiya: eski 'auto' / noma'lum / bo'sh qiymat -> tizim sozlamasi (xato chiqmaydi). 'light' | 'dark' o'zgarmaydi.
//  Eski versiyalarda `bm_scheme` kaliti (rang sxemasi) bo'lgan: u O'QILMAYDI va e'tiborsiz qoldiriladi.
export const THEME_KEY = 'bm_theme';
export const THEME_MODES = Object.freeze(['light', 'dark']);
export const DARK_QUERY = '(prefers-color-scheme: dark)';
// <meta name="theme-color">: rejim bo'yicha. Qiymat = shu rejimdagi --bg (styles/index.css bilan bir xil bo'lishi shart; test: tokens.test.js).
export const THEME_COLORS = Object.freeze({ dark: '#0b1220', light: '#f6f8fc' });

/** Tizim qorong'i rejimdami (matchMedia yo'q yoki xato bersa — qorong'i: loyihaning avvalgi default'i). */
export function systemPrefersDark() {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !!window.matchMedia(DARK_QUERY).matches;
  } catch {
    return true;
  }
}

/** 'light' | 'dark' o'zgarmaydi; boshqa har qanday qiymat ('auto', null, noma'lum) -> tizim sozlamasi. */
export function normalizeMode(value, systemDark = systemPrefersDark()) {
  if (value === 'light' || value === 'dark') return value;
  return systemDark ? 'dark' : 'light';
}

export function readStoredMode() {
  let raw = null;
  try {
    raw = localStorage.getItem(THEME_KEY);
  } catch {
    /* storage mavjud emas — tizim sozlamasi */
  }
  return normalizeMode(raw);
}

export function writeStoredMode(mode) {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* storage mavjud emas (private rejim va h.k.) — tanlov faqat shu sessiyada */
  }
}

/** Joriy temaning teskarisi. */
export function oppositeTheme(theme) {
  return theme === 'dark' ? 'light' : 'dark';
}

/** <html data-theme> va brauzer meta'larini (color-scheme, theme-color) tanlangan temaga moslaydi. */
export function applyTheme(theme, doc = document) {
  doc.documentElement.setAttribute('data-theme', theme);
  const meta = doc.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', theme);
  doc.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLORS[theme]));
}
