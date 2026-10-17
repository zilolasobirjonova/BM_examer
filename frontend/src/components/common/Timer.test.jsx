import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Timer from './Timer';

describe('Timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ortga sanaydi va MM:SS ko‘rsatadi', () => {
    render(<Timer seconds={65} />);
    expect(screen.getByRole('timer')).toHaveTextContent('01:05');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('timer')).toHaveTextContent('01:00');
  });

  it('muddat tugaganda onExpire BIR marta chaqiriladi', () => {
    const onExpire = vi.fn();
    render(<Timer seconds={3} onExpire={onExpire} />);
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('timer')).toHaveTextContent('00:00');

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('fon tabda tick o‘tib ketsa ham Date.now() farqi bo‘yicha to‘g‘ri hisoblaydi', () => {
    const onExpire = vi.fn();
    render(<Timer seconds={120} onExpire={onExpire} />);
    // Brauzer fon tabda timer'ni to'xtatdi: soat 90 soniyaga siljidi, lekin interval ishlamadi.
    act(() => {
      vi.setSystemTime(Date.now() + 90_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('timer')).toHaveTextContent('00:30');
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('expiresAt + serverOffsetMs: mijoz soati og‘sa tuzatiladi', () => {
    // Mijoz soati serverdan 60s orqada: serverNow = clientNow + 60000
    const serverNow = Date.now() + 60_000;
    const expiresAt = new Date(serverNow + 100_000).toISOString();
    render(<Timer expiresAt={expiresAt} serverOffsetMs={60_000} />);
    expect(screen.getByRole('timer')).toHaveTextContent('01:40');
  });

  it('allaqachon o‘tgan expiresAt -> darhol onExpire (bir marta)', () => {
    const onExpire = vi.fn();
    render(<Timer expiresAt={Date.now() - 1000} onExpire={onExpire} />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('unmount bo‘lganda interval tozalanadi', () => {
    const { unmount } = render(<Timer seconds={50} />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('1 soatdan ortiq vaqt H:MM:SS formatida', () => {
    render(<Timer seconds={3725} />);
    expect(screen.getByRole('timer')).toHaveTextContent('1:02:05');
  });
});
