import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PercentBar from './PercentBar';

describe('PercentBar', () => {
  it('raqam matn sifatida, chiziq aria-hidden va eni foizga teng', () => {
    const { container } = render(<PercentBar value={66.66} />);
    expect(screen.getByText('66.7%')).toBeInTheDocument();
    expect(container.querySelector('.pbar__track')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.pbar__fill').style.width).toBe('66.66%');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
  it('chegaradan oshgan qiymat qirqiladi; yaroqsiz -> "—"', () => {
    const { container, rerender } = render(<PercentBar value={140} />);
    expect(container.querySelector('.pbar__fill').style.width).toBe('100%');
    rerender(<PercentBar value="x" />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
