import { describe, expect, it } from 'vitest';
import { applyBrandToHtml, applyBrandToManifest, resolveAppName as resolveBuild } from '../../vite-plugins/brand.js';
import { APP_NAME, DEFAULT_APP_NAME, LOGO_SRC, documentTitle, resolveAppName } from './brand';

describe('brand util', () => {
  it("default nom, bo'sh/probel -> default, boshqasi trim", () => {
    expect(DEFAULT_APP_NAME).toBe('BM Examer');
    expect(APP_NAME).toBe('BM Examer'); // testda VITE_APP_NAME berilmagan
    expect([undefined, '', '   ', 5].map(resolveAppName)).toEqual(Array(4).fill('BM Examer'));
    expect(resolveAppName('  Mening Maktabim ')).toBe('Mening Maktabim');
  });
  it('build va runtime qoidalari bir xil', () => {
    for (const v of [undefined, '', ' A ', 'Imtihon']) expect(resolveBuild(v)).toBe(resolveAppName(v));
  });
  it('document.title shabloni', () => {
    expect(documentTitle('Testlar')).toBe('Testlar | BM Examer');
    expect(documentTitle('Testlar', 'Maktab')).toBe('Testlar | Maktab');
    expect(documentTitle('', 'Maktab')).toBe('Maktab');
    expect(documentTitle(undefined)).toBe('BM Examer');
  });
  it("logotip yo'li", () => {
    expect(LOGO_SRC).toBe('/logo.svg');
  });
});

describe('vite-plugins/brand.js almashtirish', () => {
  it('HTML: nom hamma joyda, escape qilinadi; og:image faqat VITE_SITE_URL bilan', () => {
    const html = '<head><title>%APP_NAME%</title><meta content="%APP_NAME% — x"></head>';
    expect(applyBrandToHtml(html, 'A "B" <c>')).toBe('<head><title>A &quot;B&quot; &lt;c&gt;</title><meta content="A &quot;B&quot; &lt;c&gt; — x"></head>');
    expect(applyBrandToHtml(html, 'A')).not.toMatch(/og:image/);
    expect(applyBrandToHtml(html, 'A', 'https://x.uz/')).toMatch(/og:image" content="https:\/\/x\.uz\/icons\/icon-512\.png"/);
  });
  it('manifest: JSON-escape; natija yaroqli JSON', () => {
    const tpl = '{"name": "%APP_NAME% — onlayn", "short_name": "%APP_NAME%"}';
    const out = JSON.parse(applyBrandToManifest(tpl, 'Maktab "1"'));
    expect(out).toEqual({ name: 'Maktab "1" — onlayn', short_name: 'Maktab "1"' });
  });
});
