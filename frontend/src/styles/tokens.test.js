import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODES, SCHEMES, checkPairs, contrast, loadTokens, parseColor, readCss } from '../test/tokensCss';
import { THEME_COLORS } from '../utils/theme';

// Bosqich 15: rang sxemalari (3) x rejim (2) = 6 kombinatsiya. Har birida barcha majburiy tokenlar aniqlangan bo'lishi
// va asosiy juftliklar WCAG kontrastiga javob berishi shart (statik tekshiruv: CSS fayl o'qiladi, brauzer kerak emas).
const css = readCss();
const tokens = loadTokens(css);
const COMBOS = SCHEMES.flatMap((s) => MODES.map((m) => [s, m]));

const REQUIRED = [
  '--bg', '--bg-glow-1', '--bg-glow-2', '--surface', '--surface-hover', '--surface-solid', '--glass-bg', '--input-bg', '--border', '--border-strong', '--overlay',
  '--text', '--text-muted', '--text-faint', '--control-border',
  '--primary', '--primary-text', '--primary-solid', '--on-primary-solid', '--focus-ring', '--primary-rgb', '--muted-rgb',
  '--accent', '--accent-text', '--accent-rgb',
  '--danger', '--danger-solid', '--danger-text', '--success', '--success-text', '--warning', '--warning-text', '--info', '--info-text',
  '--danger-rgb', '--success-rgb', '--warning-rgb', '--info-rgb',
  '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-grid',
  '--petal-1', '--petal-2', '--petal-3', '--leaf', '--floral-opacity', '--bloom-bg', '--deco-line',
  '--shadow-sm', '--shadow-lg', '--shadow-primary', '--shadow-primary-hover',
  '--gradient', '--on-gradient',
  '--radius-sm', '--radius-md', '--radius-lg', '--radius-xl', '--t-fast', '--navbar-h', '--sidebar-w', '--font',
];

describe('dizayn tokenlari: 3 sxema x 2 rejim', () => {
  it("6 ta sxema-rejim bloki CSS'da bor", () => {
    for (const [s, m] of COMBOS) expect(css, `${s}/${m}`).toContain(`:root[data-scheme='${s}'][data-theme='${m}']`);
  });

  it.each(COMBOS)('%s / %s: barcha majburiy tokenlar aniqlangan', (scheme, mode) => {
    const t = tokens[`${scheme}/${mode}`];
    const missing = REQUIRED.filter((k) => !(k in t));
    expect(missing).toEqual([]);
  });

  it.each(COMBOS)('%s / %s: ranglar parse qilinadi (HEX/rgba)', (scheme, mode) => {
    const t = tokens[`${scheme}/${mode}`];
    for (const k of ['--bg', '--surface-solid', '--glass-bg', '--text', '--primary', '--primary-text', '--primary-solid', '--accent', '--control-border', '--on-gradient']) {
      expect(() => parseColor(t[k]), k).not.toThrow();
    }
  });

  it("sxemaga xos tokenlar umumiy blokda takrorlanmagan (rejim bloki faqat semantik ranglar)", () => {
    const base = tokens['blue/dark'];
    expect(Object.keys(base).length).toBeGreaterThan(40);
    const sharedBlock = css.slice(css.indexOf(':root,\n:root[data-theme=\'dark\']'), css.indexOf("/* ===== SXEMA 1"));
    for (const k of ['--bg:', '--primary:', '--gradient:', '--chart-1:', '--text:']) expect(sharedBlock).not.toContain(k);
  });

  it('theme-color (THEME_COLORS) = shu sxema/rejimdagi --bg; index.html va theme-init.js bilan mos', () => {
    const init = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8');
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    for (const [s, m] of COMBOS) {
      expect(THEME_COLORS[s][m], `${s}/${m}`).toBe(tokens[`${s}/${m}`]['--bg']);
      expect(init).toContain(THEME_COLORS[s][m]);
    }
    expect(html).toContain('data-scheme="blue"'); // standart
    expect(html).toContain(`content="${THEME_COLORS.blue.dark}" media="(prefers-color-scheme: dark)"`);
    expect(html).toContain(`content="${THEME_COLORS.blue.light}" media="(prefers-color-scheme: light)"`);
  });

  it('"rose" tokenlari avvalgi pushti dizayn bilan bir xil (asosiy qiymatlar)', () => {
    expect(tokens['rose/dark']).toMatchObject({ '--bg': '#1d0f1f', '--surface-solid': '#2a1530', '--primary': '#f472b6', '--text': '#fbe9f3', '--floral-opacity': '0.5' });
    expect(tokens['rose/light']).toMatchObject({ '--bg': '#fff7fa', '--primary-text': '#be185d', '--text': '#3b1030', '--floral-opacity': '0.7' });
  });

  it('standart (blue) va emerald da gul tokenlari nol opacity, pushti ranglar yo\'q', () => {
    for (const s of ['blue', 'emerald']) {
      for (const m of MODES) {
        const t = tokens[`${s}/${m}`];
        expect(t['--floral-opacity']).toBe('0');
        const all = Object.values(t).join(' ').toLowerCase();
        for (const pink of ['#be185d', '#f472b6', '#f9a8d4', '#3b1030', '#fff7fa', '#1d0f1f', '#ec4899']) expect(all, `${s}/${m} ${pink}`).not.toContain(pink);
      }
    }
  });
});

describe('kontrast (WCAG 2.x): har sxema x rejim', () => {
  it.each(COMBOS)('%s / %s: matn >=4.5:1, UI/grafik/fokus >=3:1, tugma matni >=4.5:1', (scheme, mode) => {
    const rows = checkPairs(tokens[`${scheme}/${mode}`]);
    const fails = rows.filter((r) => r.ratio < r.min).map((r) => `${r.name}: ${r.ratio.toFixed(2)} < ${r.min}`);
    expect(fails).toEqual([]);
    expect(rows.length).toBeGreaterThan(60);
  });

  it('grafik palitrasi: 6 ta turli rang', () => {
    for (const [s, m] of COMBOS) {
      const t = tokens[`${s}/${m}`];
      const cols = [1, 2, 3, 4, 5, 6].map((i) => t[`--chart-${i}`].toLowerCase());
      expect(new Set(cols).size, `${s}/${m}`).toBe(6);
    }
  });

  it('kontrast funksiyasi: qora/oq = 21, bir xil = 1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('qattiq rang qoldiqlari (pushti) standart sxemada chiqmasligi uchun manba tekshiruvi', () => {
  const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');
  it("Exam.css, toastConfig.js, public/logo.svg, manifest da pushti qattiq rang yo'q", () => {
    const pink = /#(be185d|f472b6|f9a8d4|3b1030|fff7fa|1d0f1f|ec4899|2a1530|fbe9f3)/i;
    for (const f of ['src/components/exam/Exam.css', 'src/utils/toastConfig.js', 'public/logo.svg', 'public/manifest.webmanifest', 'public/icons/../logo.svg']) {
      expect(read(f), f).not.toMatch(pink);
    }
  });
});
