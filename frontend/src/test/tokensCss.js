// Rang tokenlarini src/styles/index.css dan statik o'qish + WCAG 2.x kontrast hisobi (test va qo'lda o'lchash uchun).
// Tuzilma: :root (umumiy) + :root[data-theme=X] (rejim) + :root[data-scheme=S][data-theme=X] (sxema x rejim) bloklari.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const SCHEMES = ['blue', 'emerald', 'rose'];
export const MODES = ['light', 'dark'];

export function readCss(file = 'src/styles/index.css') {
  return readFileSync(resolve(process.cwd(), file), 'utf8');
}

function declarations(body) {
  const out = {};
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(body.replace(/\/\*[\s\S]*?\*\//g, '')))) out[m[1]] = m[2].trim();
  return out;
}

/** Selektori `selector` bo'lgan (vergul bilan ajratilgan ro'yxatda ham) qoidalar tanasi. */
function blockFor(css, selector) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  let out = {};
  while ((m = re.exec(clean))) {
    const sels = m[1].split(',').map((s) => s.trim());
    if (sels.includes(selector)) out = { ...out, ...declarations(m[2]) };
  }
  return out;
}

/** { 'blue/dark': {...tokens}, ... } — :root + rejim + sxema bloklari birlashtirilgan. */
export function loadTokens(css = readCss()) {
  const base = blockFor(css, ':root');
  const result = {};
  for (const scheme of SCHEMES) {
    for (const mode of MODES) {
      result[`${scheme}/${mode}`] = {
        ...base,
        ...blockFor(css, `:root[data-theme='${mode}']`),
        ...blockFor(css, `:root[data-scheme='${scheme}'][data-theme='${mode}']`),
      };
    }
  }
  return result;
}

// ---- Rang matematikasi ----
/** '#rgb' | '#rrggbb' | 'rgb(...)' | 'rgba(r, g, b, a)' -> [r, g, b, a] */
export function parseColor(value) {
  const v = String(value).trim();
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)).concat(1);
  m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = v.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  throw new Error(`Rang tanib bo'lmadi: ${value}`);
}

/** fg (alfa bilan) ni bg ustiga qo'yadi (bg — to'liq qoplangan [r,g,b]). */
export function composite(fg, bg) {
  const [r, g, b, a] = Array.isArray(fg) ? fg : parseColor(fg);
  const base = Array.isArray(bg) ? bg : parseColor(bg);
  return [0, 1, 2].map((i) => [r, g, b][i] * a + base[i] * (1 - a));
}

function lin(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance([r, g, b]) {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contrast(a, b) {
  const la = luminance(Array.isArray(a) ? a : parseColor(a));
  const lb = luminance(Array.isArray(b) ? b : parseColor(b));
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** linear-gradient(...) ichidagi rang to'xtash nuqtalari (#hex | rgba()). */
export function gradientStops(value) {
  return [...String(value).matchAll(/(#[0-9a-f]{3,6}\b|rgba?\([^)]*\))/gi)].map((m) => parseColor(m[1]));
}

/**
 * Bitta sxema x rejim uchun barcha tekshiriladigan juftliklar.
 * @returns {Array<{group:string,name:string,min:number,ratio:number}>}
 */
export function checkPairs(t) {
  const bg = parseColor(t['--bg']);
  const solid = parseColor(t['--surface-solid']);
  const card = composite(t['--glass-bg'], bg); // .card: shaffof qatlam sahifa foni ustida
  const rows = [];
  const add = (group, name, fg, back, min) => rows.push({ group, name, min, ratio: contrast(fg, back) });

  const surfaces = { bg, 'surface-solid': solid, card };
  for (const [sname, s] of Object.entries(surfaces)) {
    for (const k of ['--text', '--text-muted', '--text-faint', '--primary-text', '--accent-text', '--danger-text', '--success-text', '--warning-text', '--info-text']) {
      add('matn', `${k} / ${sname}`, parseColor(t[k]), s, 4.5);
    }
    for (const k of ['--control-border', '--primary']) add('UI', `${k} / ${sname}`, parseColor(t[k]), s, 3);
    for (let i = 1; i <= 6; i += 1) add('grafik', `--chart-${i} / ${sname}`, parseColor(t[`--chart-${i}`]), s, 3);
  }
  // Matn: ustiga qo'yilgan --surface-hover (hover holati) va --bloom-bg (sarlavha kartasi, eng yomon chekka)
  const hover = composite(t['--surface-hover'], solid);
  for (const k of ['--text', '--text-muted', '--primary-text']) add('matn', `${k} / surface-hover`, parseColor(t[k]), hover, 4.5);
  gradientStops(t['--bloom-bg']).forEach((stop, i) => {
    const under = composite(stop, card);
    for (const k of ['--text', '--text-muted', '--primary-text']) add('matn', `${k} / bloom-bg chekka ${i + 1}`, parseColor(t[k]), under, 4.5);
  });
  // Tugma / avatar / sidebar faol: gradient chekkalari ustida --on-gradient
  gradientStops(t['--gradient']).forEach((stop, i) => add('tugma', `--on-gradient / gradient chekka ${i + 1}`, parseColor(t['--on-gradient']), stop, 4.5));
  add('tugma', '--on-primary-solid / --primary-solid', parseColor(t['--on-primary-solid']), parseColor(t['--primary-solid']), 4.5);
  add('tugma', '--on-primary-solid / --danger-solid', parseColor(t['--on-primary-solid']), parseColor(t['--danger-solid']), 4.5);
  // Fokus halqasi: outline = --primary (>=3:1 sahifa va karta fonida); --focus-ring (shaffof) — alohida ma'lumot
  add('fokus', 'outline --primary / bg', parseColor(t['--primary']), bg, 3);
  add('fokus', 'outline --primary / surface-solid', parseColor(t['--primary']), solid, 3);
  return rows;
}
