// Tema mantig'i (ThemeContext va public/theme-init.js bilan bir xil qoidalar — o'zgartirsangiz IKKALASINI yangilang).
//
//  mode  (foydalanuvchi tanlovi, localStorage `bm_theme`): 'auto' | 'light' | 'dark'. Default — 'auto'.
//  theme (haqiqiy ko'rinish, <html data-theme>):           'light' | 'dark'. 'auto' da tizim (prefers-color-scheme) belgilaydi.
//
// Migratsiya: eski versiyada `bm_theme` faqat 'light' | 'dark' edi — ular O'ZGARMAY saqlanadi (aniq tanlov sifatida).
// Bo'sh/noma'lum qiymat -> 'auto'.
export const THEME_KEY = 'bm_theme';
export const THEME_MODES = Object.freeze(['auto', 'light', 'dark']);
export const DARK_QUERY = '(prefers-color-scheme: dark)';
export const THEME_COLORS = Object.freeze({ dark: '#1d0f1f', light: '#fff7fa' });

export const MODE_LABELS = Object.freeze({ auto: 'Avto', light: "Yorug'", dark: "Qorong'i" });

export function normalizeMode(value) {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto';
}

export function readStoredMode() {
  try {
    return normalizeMode(localStorage.getItem(THEME_KEY));
  } catch {
    return 'auto';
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
 *  - color-scheme meta: 'auto' da "dark light" (index.html dagidek); aniq tanlovda faqat o'sha.
 *  - theme-color meta'lar (media bilan): 'auto' da har biri o'z rangida; aniq tanlovda ikkalasi tanlangan rangda
 *    (aks holda tizim boshqa temada bo'lsa manzil paneli noto'g'ri rangda qolardi).
 */
export function applyTheme(mode, theme, doc = document) {
  const root = doc.documentElement;
  root.setAttribute('data-theme', theme);
  const scheme = doc.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', mode === 'auto' ? 'dark light' : mode);
  doc.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const media = meta.getAttribute('media') || '';
    const own = /dark/.test(media) ? 'dark' : 'light';
    meta.setAttribute('content', THEME_COLORS[mode === 'auto' ? own : theme]);
  });
}
