import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useExitGuard from './useExitGuard';

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', window.location.href);
});

describe('useExitGuard', () => {
  it('beforeunload faqat faol bo‘lganda to‘siladi', () => {
    const { rerender } = renderHook(({ active }) => useExitGuard({ active, navigate: vi.fn() }), { initialProps: { active: true } });
    const e1 = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e1);
    expect(e1.defaultPrevented).toBe(true);

    rerender({ active: false });
    const e2 = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e2);
    expect(e2.defaultPrevented).toBe(false);
  });

  it('ichki havola bosilsa navigatsiya to‘xtaydi, tasdiqlansa navigate chaqiriladi', () => {
    const navigate = vi.fn();
    const { result } = renderHook(() => useExitGuard({ active: true, navigate }));
    const a = document.createElement('a');
    a.href = '/student/tests?x=1';
    document.body.appendChild(a);
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    act(() => {
      a.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(result.current.pending).toEqual({ type: 'link', href: '/student/tests?x=1' });
    act(() => result.current.confirmLeave());
    expect(navigate).toHaveBeenCalledWith('/student/tests?x=1');
    expect(result.current.pending).toBeNull();
    a.remove();
  });

  it('Ctrl+click, tashqi havola va target=_blank to‘silmaydi; bekor qilish', () => {
    const { result } = renderHook(() => useExitGuard({ active: true, navigate: vi.fn() }));
    const mk = (href, attrs = {}) => {
      const a = document.createElement('a');
      a.href = href;
      Object.entries(attrs).forEach(([k, v]) => a.setAttribute(k, v));
      document.body.appendChild(a);
      return a;
    };
    const ext = mk('https://example.com/x');
    const blank = mk('/student', { target: '_blank' });
    const plain = mk('/student');
    const e1 = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    ext.dispatchEvent(e1);
    const e2 = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    blank.dispatchEvent(e2);
    const e3 = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    plain.dispatchEvent(e3);
    expect([e1.defaultPrevented, e2.defaultPrevented, e3.defaultPrevented]).toEqual([false, false, false]);
    expect(result.current.pending).toBeNull();

    act(() => {
      plain.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(result.current.pending?.type).toBe('link');
    act(() => result.current.stay());
    expect(result.current.pending).toBeNull();
    [ext, blank, plain].forEach((n) => n.remove());
  });

  it('brauzer "Orqaga": qo‘riqchi yozuv qo‘yiladi, popstate pending o‘rnatadi; qolish qo‘riqchini qayta qo‘yadi; chiqish history.back', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { result } = renderHook(() => useExitGuard({ active: true, navigate: vi.fn() }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.history.state?.bmExamGuard).toBe(true);

    // "Orqaga": qo'riqchisiz holat
    window.history.replaceState({}, '', window.location.href);
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.pending).toEqual({ type: 'history' });
    act(() => result.current.stay());
    expect(push).toHaveBeenCalledTimes(2);
    expect(window.history.state?.bmExamGuard).toBe(true);

    window.history.replaceState({}, '', window.location.href);
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    act(() => result.current.confirmLeave());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('qo‘riqchi yozuv ikkilanmaydi (qayta ishga tushganda)', () => {
    const push = vi.spyOn(window.history, 'pushState');
    window.history.replaceState({ bmExamGuard: true }, '', window.location.href);
    renderHook(() => useExitGuard({ active: true, navigate: vi.fn() }));
    expect(push).not.toHaveBeenCalled();
  });
});
