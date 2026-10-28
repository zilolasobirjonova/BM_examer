import { describe, expect, it } from 'vitest';
import { MODES, SCHEMES, composite, contrast, loadTokens, parseColor, readCss } from '../test/tokensCss';

// Sinf jamlama jadvali: ball tonlari (yashil/to'q sariq/ko'k/qizil matn) hamma fonlarda — oddiy karta, 1-o'rin qatori
// (asosiy rang tinti, 14%) va samaradorlik qatori (aksent tinti, 22%) — 3 sxema x 2 rejimda >= 4.5:1 (WCAG AA).
const tokens = loadTokens(readCss());
const rgbOf = (value) => value.trim().split(/\s+/).map(Number);

describe('jamlama jadvali: kontrast', () => {
  it.each(SCHEMES.flatMap((s) => MODES.map((m) => [s, m])))('%s / %s', (scheme, mode) => {
    const t = tokens[`${scheme}/${mode}`];
    const bg = parseColor(t['--bg']);
    const card = composite(t['--glass-bg'], bg);
    const first = composite([...rgbOf(t['--primary-rgb']), 0.14], card);
    const eff = composite([...rgbOf(t['--accent-rgb']), 0.22], card);
    const fails = [];
    for (const [bname, back] of Object.entries({ card, first, eff })) {
      for (const k of ['--success-text', '--warning-text', '--primary-text', '--danger-text', '--text', '--text-muted']) {
        const r = contrast(parseColor(t[k]), back);
        if (r < 4.5) fails.push(`${k} / ${bname}: ${r.toFixed(2)}`);
      }
    }
    expect(fails).toEqual([]);
  });
});
