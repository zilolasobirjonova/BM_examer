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

// '@' o'rniga backslash qo'yadi (JS satr/shablon escape chalkashligidan qochish uchun).
const bs = (str) => str.replaceAll('@', String.fromCharCode(92));

describe('parseMath: juft backslash', () => {
  it('C:@@$x$ — juft backslash escape emas, formula ishlaydi', () => {
    expect(parseMath(bs('C:@@$x$'))).toEqual([
      { type: 'text', value: bs('C:@@') },
      { type: 'inline', value: 'x' },
    ]);
  });

  it('toq backslash hamon $ ni escape qiladi', () => {
    expect(parseMath(bs('A@@@$5'))).toEqual([{ type: 'text', value: bs('A@@$5') }]);
  });
});

describe('MathRenderer: DoS himoyasi', () => {
  it('rule{99999em}{99999em} o‘lchami cheklanadi (maxSize)', () => {
    const { container } = render(<MathRenderer text={bs('$@rule{99999em}{99999em}$')} />);
    expect(container.querySelector('.katex')).toBeInTheDocument();
    // Manba matni annotatsiyada qoladi, lekin hosil bo'lgan o'lchamlar 10em ga qisqargan.
    const styles = Array.from(container.querySelectorAll('[style]')).map((el) => el.getAttribute('style')).join(';');
    expect(styles).toMatch(/10em/);
    expect(styles).not.toMatch(/99999/);
  });

  it('2001 belgilik formula render qilinmaydi — oddiy matn bo‘lib qoladi', () => {
    const long = 'x'.repeat(2001);
    const { container } = render(<MathRenderer text={`a $${long}$ b`} />);
    expect(container.querySelector('.katex')).toBeNull();
    expect(container.textContent).toBe(`a $${long}$ b`);
  });

  it('2000 belgilik formula hali render qilinadi', () => {
    const { container } = render(<MathRenderer text={`$${'x'.repeat(2000)}$`} />);
    expect(container.querySelector('.katex')).toBeInTheDocument();
  });

  it('rekursiv makro ($@def@a{@a@a}@a$) qotmaydi', () => {
    const t0 = Date.now();
    const { container } = render(<MathRenderer text={bs('$@def@a{@a@a}@a$')} />);
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(container.querySelector('.math-text')).toBeInTheDocument();
  });

  it('200 tadan ortiq formula render qilinmaydi, qolgani matn', () => {
    const text = Array.from({ length: 250 }, (_, i) => `$a${i}$`).join(' ');
    const { container } = render(<MathRenderer text={text} />);
    expect(container.querySelectorAll('.katex')).toHaveLength(200);
    expect(container.textContent).toContain('$a249$');
  });

  it('juda uzun matn (50000 belgi) tez chiqadi va to‘liq saqlanadi', () => {
    const text = 'a $b '.repeat(10000);
    const t0 = Date.now();
    const { container } = render(<MathRenderer text={text} />);
    expect(Date.now() - t0).toBeLessThan(10000);
    expect(container.textContent.replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '));
  });
});
