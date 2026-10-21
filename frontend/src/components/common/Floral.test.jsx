import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Floral, { FloralSprite } from './Floral';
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
