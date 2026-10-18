import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useCountdown from './useCountdown';

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('expiresAt undefined -> qiymat: hech bir renderda expired=true bo‘lmaydi', () => {
    const seen = [];
    const { rerender, result } = renderHook(
      (props) => {
        const r = useCountdown(props);
        seen.push(r.expired);
        return r;
      },
      { initialProps: { expiresAt: undefined } },
    );
    rerender({ expiresAt: Date.now() + 60_000 });
    expect(seen.every((v) => v === false)).toBe(true);
    expect(result.current.remainingSeconds).toBe(60);
  });

  it('muddati o‘tgan expiresAt -> yangi (kelajak) qiymatga o‘tganda eski expired=true qolib ketmaydi', () => {
    const seen = [];
    const { rerender } = renderHook(
      (props) => {
        const r = useCountdown(props);
        seen.push(r.expired);
        return r;
      },
      { initialProps: { expiresAt: Date.now() - 1000 } },
    );
    expect(seen.at(-1)).toBe(true);
    seen.length = 0;
    rerender({ expiresAt: Date.now() + 30_000 });
    expect(seen.every((v) => v === false)).toBe(true);
  });

  it('haqiqatan tugagach expired=true va onExpire bir marta', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() => useCountdown({ seconds: 2, onExpire }));
    expect(result.current.expired).toBe(false);
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.expired).toBe(true);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('maqsad yo‘q (expiresAt ham, seconds ham) — expired=false', () => {
    const { result } = renderHook(() => useCountdown({}));
    expect(result.current.expired).toBe(false);
    expect(result.current.remainingSeconds).toBe(0);
  });

  it('serverOffsetMs hisobga olinadi', () => {
    const { result } = renderHook(() => useCountdown({ expiresAt: Date.now() + 100_000, serverOffsetMs: 40_000 }));
    expect(result.current.remainingSeconds).toBe(60);
  });
});
