import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Floral, { FloralSprite, SchemeFloralSprite } from './Floral';
import { ThemeProvider } from '../../context/ThemeContext';
import Logo from '../layout/Logo';

describe('Floral', () => {
  it('dekorativ: aria-hidden, focusable=false, symbol ga murojaat', () => {
    const { container } = render(<Floral name="tulip" className="x" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveClass('floral', 'floral--tulip', 'x');
    expect(svg.querySelector('use')).toHaveAttribute('href', '#bm-tulip');
  });

  it('sprite aria-hidden va 4 ta symbol', () => {
    const { container } = render(<FloralSprite />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect([...container.querySelectorAll('symbol')].map((s) => s.id)).toEqual(['bm-rose', 'bm-daisy', 'bm-tulip', 'bm-sprig']);
  });
});

describe('Logo', () => {
  it('havola nomi o\'zgarmagan, gul belgisi dekorativ', () => {
    const { container, getByRole } = render(
      <MemoryRouter>
        <Logo />
      </MemoryRouter>,
    );
    expect(getByRole('link')).toHaveAttribute('aria-label', expect.stringContaining('bosh sahifa'));
    expect(container.querySelector('.logo__floral')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Floral faqat "rose" sxemasida (Bosqich 15)', () => {
  const renderSprite = () =>
    render(
      <ThemeProvider>
        <SchemeFloralSprite />
      </ThemeProvider>,
    );
  it('SchemeFloralSprite: blue (standart) va emerald da DOM ga chiqmaydi, rose da 4 symbol', () => {
    localStorage.clear();
    expect(renderSprite().container.querySelector('svg')).toBeNull();
    localStorage.setItem('bm_scheme', 'emerald');
    expect(renderSprite().container.querySelector('svg')).toBeNull();
    localStorage.setItem('bm_scheme', 'rose');
    const { container } = renderSprite();
    expect(container.querySelectorAll('symbol')).toHaveLength(4);
    localStorage.clear();
  });

  it("CSS: rose bo'lmagan hamma sxemada .floral yashirin, gul chizig'i va burchak dekori neytral muqobilga almashadi", () => {
    const css = readFileSync(resolve(process.cwd(), 'src/components/common/Floral.css'), 'utf8');
    expect(css).toMatch(/:root:not\(\[data-scheme='rose'\]\) \.floral \{\s*display: none;/);
    expect(css).toContain(":root:not([data-scheme='rose']) .footer .floral-line");
    for (const sel of ['.auth-page::before', '.page-header::after', '.state-box:not(.state-box--compact)::before', '.hero::before']) {
      expect(css, sel).toContain(`:root:not([data-scheme='rose']) ${sel}`);
    }
    // Neytral dekor qattiq ranglarsiz (faqat tokenlar)
    const deco = css.slice(css.indexOf('Bosqich 15'));
    expect(deco.replace(/#000/g, "")).not.toMatch(/#[0-9a-f]{3,6}/i); // #000 — faqat mask (rang emas)
  });
});
