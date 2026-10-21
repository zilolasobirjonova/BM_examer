import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// "Pushti gul" dizayni: yangi tokenlar ikkala temada ham aniqlangan bo'lishi shart (statik tekshiruv).
const css = readFileSync(resolve(process.cwd(), 'src/styles/index.css'), 'utf8');
const dark = css.slice(css.indexOf(":root[data-theme='dark']"), css.indexOf(":root[data-theme='light']"));
const light = css.slice(css.indexOf(":root[data-theme='light']"), css.indexOf('/* ===== Reset'));

const REQUIRED = ['--petal-1', '--petal-2', '--petal-3', '--leaf', '--floral-opacity', '--bloom-bg', '--primary', '--primary-text', '--bg', '--surface-solid', '--text'];

describe('dizayn tokenlari', () => {
  it.each(REQUIRED)('%s ikkala temada aniqlangan', (token) => {
    expect(dark).toContain(`${token}:`);
    expect(light).toContain(`${token}:`);
  });

  it('grafik ranglari (6 ta) ikkala temada bor', () => {
    for (let i = 1; i <= 6; i += 1) {
      expect(dark).toContain(`--chart-${i}:`);
      expect(light).toContain(`--chart-${i}:`);
    }
  });
});
