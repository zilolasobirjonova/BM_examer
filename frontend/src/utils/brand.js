// Brend: sayt nomi va logotip BIR joyda. Nom — build-time `VITE_APP_NAME` (default "BM Examer"); logotip — public/logo.svg.
// index.html va manifest uchun xuddi shu qoida vite-plugins/brand.js da (build vaqtida). README: "Brendni o'zgartirish".
export const DEFAULT_APP_NAME = 'BM Examer';
export const LOGO_SRC = '/logo.svg';

export function resolveAppName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  return name || DEFAULT_APP_NAME;
}

export const APP_NAME = resolveAppName(import.meta.env?.VITE_APP_NAME);

/** "Sahifa | Nom" (sarlavha bo'sh bo'lsa — faqat nom). */
export function documentTitle(page, appName = APP_NAME) {
  return page ? `${page} | ${appName}` : appName;
}
