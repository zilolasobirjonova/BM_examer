import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODES, checkPairs, contrast, loadTokens, parseColor, readCss } from '../test/tokensCss';
import { THEME_COLORS } from '../utils/theme';

// Yagona ko'k-oltin palitra x rejim (2): har birida barcha majburiy tokenlar aniqlangan bo'lishi
// va asosiy juftliklar WCAG kontrastiga javob berishi shart (statik tekshiruv: CSS fayl o'qiladi, brauzer kerak emas).
const css = readCss();
const tokens = loadTokens(css);

const REQUIRED = [
  '--bg', '--bg-glow-1', '--bg-glow-2', '--surface', '--surface-hover', '--surface-solid', '--glass-bg', '--input-bg', '--border', '--border-strong', '--overlay',
  '--text', '--text-muted', '--text-faint', '--control-border',
  '--primary', '--primary-text', '--primary-solid', '--on-primary-solid', '--focus-ring', '--primary-rgb', '--muted-rgb',
  '--accent', '--accent-text', '--accent-rgb',
  '--danger', '--danger-solid', '--danger-text', '--success', '--success-text', '--warning', '--warning-text', '--info', '--info-text',
  '--danger-rgb', '--success-rgb', '--warning-rgb', '--info-rgb',
  '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-grid',
  '--bloom-bg', '--deco-line',
  '--shadow-sm', '--shadow-lg', '--shadow-primary', '--shadow-primary-hover',
  '--gradient', '--on-gradient',
  '--radius-sm', '--radius-md', '--radius-lg', '--radius-xl', '--t-fast', '--navbar-h', '--sidebar-w', '--font',
];

describe("dizayn tokenlari: ko'k-oltin palitra x 2 rejim", () => {
  it("rejim bloklari CSS'da bor, rang sxemasi (data-scheme) qoldiqlari yo'q", () => {
    for (const m of MODES) expect(css, m).toContain(`:root[data-theme='${m}']`);
    expect(css).not.toContain('data-scheme');
  });

  it.each(MODES)('%s: barcha majburiy tokenlar aniqlangan', (mode) => {
    const missing = REQUIRED.filter((k) => !(k in tokens[mode]));
    expect(missing).toEqual([]);
  });

  it.each(MODES)('%s: ranglar parse qilinadi (HEX/rgba)', (mode) => {
    const t = tokens[mode];
    for (const k of ['--bg', '--surface-solid', '--glass-bg', '--text', '--primary', '--primary-text', '--primary-solid', '--accent', '--control-border', '--on-gradient']) {
      expect(() => parseColor(t[k]), k).not.toThrow();
    }
  });

  it('theme-color (THEME_COLORS) = shu rejimdagi --bg; index.html va theme-init.js bilan mos', () => {
    const init = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8');
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    for (const m of MODES) {
      expect(THEME_COLORS[m], m).toBe(tokens[m]['--bg']);
      expect(init).toContain(THEME_COLORS[m]);
    }
    expect(html).not.toContain('data-scheme');
    expect(html).toContain(`content="${THEME_COLORS.dark}" media="(prefers-color-scheme: dark)"`);
    expect(html).toContain(`content="${THEME_COLORS.light}" media="(prefers-color-scheme: light)"`);
  });

  it("palitra ko'k: --primary ko'k tusli (B kanali R va G dan baland), pushti/zumrad qoldiqlari yo'q", () => {
    for (const m of MODES) {
      const t = tokens[m];
      const [r, g, b] = parseColor(t['--primary']);
      expect(b, `${m} --primary`).toBeGreaterThan(Math.max(r, g));
      const all = Object.values(t).join(' ').toLowerCase();
      for (const old of ['#be185d', '#f472b6', '#f9a8d4', '#3b1030', '#fff7fa', '#1d0f1f', '#ec4899', '#047857', '#34d399', '#08181a']) expect(all, `${m} ${old}`).not.toContain(old);
    }
  });
});

describe('kontrast (WCAG 2.x): har rejim', () => {
  it.each(MODES)('%s: matn >=4.5:1, UI/grafik/fokus >=3:1, tugma matni >=4.5:1', (mode) => {
    const rows = checkPairs(tokens[mode]);
    const fails = rows.filter((r) => r.ratio < r.min).map((r) => `${r.name}: ${r.ratio.toFixed(2)} < ${r.min}`);
    expect(fails).toEqual([]);
    expect(rows.length).toBeGreaterThan(60);
  });

  it('grafik palitrasi: 6 ta turli rang', () => {
    for (const m of MODES) {
      const cols = [1, 2, 3, 4, 5, 6].map((i) => tokens[m][`--chart-${i}`].toLowerCase());
      expect(new Set(cols).size, m).toBe(6);
    }
  });

  it('kontrast funksiyasi: qora/oq = 21, bir xil = 1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('qattiq rang qoldiqlari (pushti) chiqmasligi uchun manba tekshiruvi', () => {
  const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');
  it("Exam.css, toastConfig.js, public/logo.svg, manifest da pushti qattiq rang yo'q", () => {
    const pink = /#(be185d|f472b6|f9a8d4|3b1030|fff7fa|1d0f1f|ec4899|2a1530|fbe9f3)/i;
    for (const f of ['src/components/exam/Exam.css', 'src/utils/toastConfig.js', 'public/logo.svg', 'public/manifest.webmanifest', 'public/icons/../logo.svg']) {
      expect(read(f), f).not.toMatch(pink);
    }
  });
});
