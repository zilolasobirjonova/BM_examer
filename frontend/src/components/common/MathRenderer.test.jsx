import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import MathRenderer from './MathRenderer';
import { parseMath } from '../../utils/parseMath';

describe('parseMath', () => {
  it('inline va blok segmentlarga ajratadi', () => {
    expect(parseMath('A $x^2$ va $$\\frac{a}{b}$$ tugadi')).toEqual([
      { type: 'text', value: 'A ' },
      { type: 'inline', value: 'x^2' },
      { type: 'text', value: ' va ' },
      { type: 'block', value: '\\frac{a}{b}' },
      { type: 'text', value: ' tugadi' },
    ]);
  });

  it('pul belgilari formula bo‘lmaydi; \\$ literal', () => {
    expect(parseMath('Narx $5 va $10')).toEqual([{ type: 'text', value: 'Narx $5 va $10' }]);
    expect(parseMath('Narx \\$5')).toEqual([{ type: 'text', value: 'Narx $5' }]);
  });

  it('yopilmagan $ matn bo‘lib qoladi; bo‘sh qiymat xavfsiz', () => {
    expect(parseMath('a $b')).toEqual([{ type: 'text', value: 'a $b' }]);
    expect(parseMath(null)).toEqual([]);
    expect(parseMath('$$ $$')).toEqual([{ type: 'text', value: '$$ $$' }]);
  });
});

describe('MathRenderer', () => {
  it('inline formulani KaTeX bilan chiqaradi', () => {
    const { container } = render(<MathRenderer text="Yechim: $x^2 + 1$ ga teng" />);
    expect(container.querySelector('[data-math="inline"] .katex')).toBeInTheDocument();
    expect(container.querySelector('.katex-display')).not.toBeInTheDocument();
    expect(container.textContent).toContain('Yechim:');
  });

  it('blok formulani displayMode da chiqaradi', () => {
    const { container } = render(<MathRenderer text={'$$\\sum_{i=1}^{n} i$$'} />);
    expect(container.querySelector('[data-math="block"] .katex-display')).toBeInTheDocument();
  });

  it('oddiy matndagi zararli HTML escape qilinadi (element yaratilmaydi)', () => {
    const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script><b>qalin</b>';
    const { container } = render(<MathRenderer text={evil} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toBe(evil);
  });

  it('formula ichidagi HTML ham ijro etilmaydi', () => {
    const { container } = render(<MathRenderer text={'$<img src=x onerror=alert(1)>$'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('trust:false — \\href havolasi yaratilmaydi', () => {
    const { container } = render(<MathRenderer text={'$\\href{javascript:alert(1)}{klik}$'} />);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  it('noto‘g‘ri formula ilovani yiqitmaydi (throwOnError:false)', () => {
    const { container } = render(<MathRenderer text={'$\\frac{1$'} />);
    expect(container.querySelector('.math-text')).toBeInTheDocument();
    expect(container.textContent.length).toBeGreaterThan(0);
  });
});
