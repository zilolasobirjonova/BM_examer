import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import useAsync from './useAsync';
import { apiError, deferred } from '../test/renderPage';

describe('useAsync', () => {
  it('yuklanadi -> data; loading true dan false ga', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: 1 });
    const { result } = renderHook(() => useAsync(fetcher, 'k'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ ok: 1 });
    expect(result.current.error).toBeNull();
    expect(fetcher.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });

  it('xato parse qilinadi (message, status, code)', async () => {
    const fetcher = vi.fn().mockRejectedValue(apiError(403, { detail: 'Faqat admin uchun.', code: 'permission_denied' }));
    const { result } = renderHook(() => useAsync(fetcher, 'k'));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error).toMatchObject({ message: 'Faqat admin uchun.', status: 403, code: 'permission_denied' });
    expect(result.current.data).toBeNull();
  });

  it('reload() qayta so‘rov yuboradi (xatodan keyin ham)', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(apiError(500)).mockResolvedValue('ok');
    const { result } = renderHook(() => useAsync(fetcher, 'k'));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    act(() => result.current.reload());
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    await waitFor(() => expect(result.current.data).toBe('ok'));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('STALE: eski so‘rov kechroq tugasa yangisini bosib ketmaydi (signal e‘tiborsiz qoldirilsa ham)', async () => {
    const first = deferred();
    const second = deferred();
    const fetchers = { a: () => first.promise, b: () => second.promise };
    const { result, rerender } = renderHook(({ k }) => useAsync(fetchers[k], k), { initialProps: { k: 'a' } });
    rerender({ k: 'b' });
    await act(async () => second.resolve('YANGI'));
    await waitFor(() => expect(result.current.data).toBe('YANGI'));
    await act(async () => first.resolve('ESKI'));
    expect(result.current.data).toBe('YANGI');
    expect(result.current.loading).toBe(false);
  });

  it('STALE: eski so‘rov xatosi yangi natijani buzmaydi', async () => {
    const first = deferred();
    const second = deferred();
    const fetchers = { a: () => first.promise, b: () => second.promise };
    const { result, rerender } = renderHook(({ k }) => useAsync(fetchers[k], k), { initialProps: { k: 'a' } });
    rerender({ k: 'b' });
    await act(async () => second.resolve('YANGI'));
    await act(async () => first.reject(apiError(500)));
    expect(result.current.data).toBe('YANGI');
    expect(result.current.error).toBeNull();
  });

  it('key o‘zgarganda oldingi so‘rov abort qilinadi', () => {
    const signals = [];
    const fetcher = (signal) => {
      signals.push(signal);
      return new Promise(() => {});
    };
    const { rerender, unmount } = renderHook(({ k }) => useAsync(fetcher, k), { initialProps: { k: 'a' } });
    rerender({ k: 'b' });
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
    unmount();
    expect(signals[1].aborted).toBe(true);
  });

  it('yuklanayotganda oldingi data saqlanadi (miltillamasin)', async () => {
    const second = deferred();
    const fetchers = { a: () => Promise.resolve('A'), b: () => second.promise };
    const { result, rerender } = renderHook(({ k }) => useAsync(fetchers[k], k), { initialProps: { k: 'a' } });
    await waitFor(() => expect(result.current.data).toBe('A'));
    rerender({ k: 'b' });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBe('A');
    await act(async () => second.resolve('B'));
    expect(result.current.data).toBe('B');
  });

  it('bekor qilingan (ERR_CANCELED) so‘rov xato sifatida ko‘rsatilmaydi', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce({ code: 'ERR_CANCELED', isAxiosError: true }).mockResolvedValue('ok');
    const { result } = renderHook(() => useAsync(fetcher, 'k'));
    await act(async () => {});
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe('ok'));
  });
});
