import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import useTabSwitchTracker from './useTabSwitchTracker';
import { mockFullscreen } from '../test/fullscreenMock';

let visibility = 'visible';
let hasFocus = true;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  visibility = 'visible';
  hasFocus = true;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(document, 'hasFocus').mockImplementation(() => hasFocus);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const hide = () => {
  visibility = 'hidden';
  hasFocus = false;
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('blur'));
};
const show = () => {
  visibility = 'visible';
  hasFocus = true;
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
};

describe('useTabSwitchTracker', () => {
  it('blur + visibilitychange (bitta chiqish) = BITTA hisoblash', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    hide();
    expect(onSwitch).toHaveBeenCalledTimes(1);
    show();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('har yangi chiqish alohida hisoblanadi (throttle oralig‘idan keyin)', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    hide();
    show();
    vi.advanceTimersByTime(2000);
    hide();
    expect(onSwitch).toHaveBeenCalledTimes(2);
  });

  it('throttle: 1.5 s ichidagi tez alt-tab spami bir marta sanaladi', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    hide();
    show();
    vi.advanceTimersByTime(500);
    hide();
    show();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('faqat blur (fokus sahifa ichidagi iframe/ichki oynaga o‘tdi: hasFocus true) sanalmaydi', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    hasFocus = true;
    window.dispatchEvent(new Event('blur'));
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('haqiqiy blur (hasFocus false, boshqa ilova) sanaladi', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    hasFocus = false;
    window.dispatchEvent(new Event('blur'));
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('active=false (topshirilgan) bo‘lsa hech narsa sanalmaydi; active qaytsa tinglaydi', () => {
    const onSwitch = vi.fn();
    const { rerender } = renderHook(({ active }) => useTabSwitchTracker({ active, onSwitch }), { initialProps: { active: false } });
    hide();
    show();
    expect(onSwitch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    rerender({ active: true });
    hide();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('unmount: tinglovchilar olib tashlanadi', () => {
    const onSwitch = vi.fn();
    const { unmount } = renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    unmount();
    hide();
    expect(onSwitch).not.toHaveBeenCalled();
  });
});

describe('useTabSwitchTracker: to‘liq ekrandan chiqish (fullscreen=true)', () => {
  let fsm;
  beforeEach(() => {
    fsm = mockFullscreen({ startActive: true });
  });
  afterEach(() => fsm.restore());

  it('to‘liq ekrandan chiqish BITTA hisob; kirish sanalmaydi', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
    fsm.leave();
    expect(onSwitch).toHaveBeenCalledTimes(1);
    fsm.enter();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('har yangi chiqish (throttle’dan keyin) alohida hisoblanadi: chiqdi-qaytdi-chiqdi = 2', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
    fsm.leave();
    fsm.enter();
    vi.advanceTimersByTime(2000);
    fsm.leave();
    expect(onSwitch).toHaveBeenCalledTimes(2);
  });

  it('brauzer tab almashtirganda to‘liq ekrandan ham chiqarsa (visibility + blur + fullscreenchange) = BITTA hisob', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
    hide();
    fsm.leave();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('teskari tartib: avval fullscreenchange, keyin blur/visibility = BITTA hisob', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
    fsm.leave();
    hide();
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it('Esc bilan chiqish (blur yo‘q) sanaladi, keyin qaytib kirib, keyinroq haqiqiy tab almashtirish alohida sanaladi', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
    fsm.leave();
    fsm.enter();
    vi.advanceTimersByTime(2000);
    hide();
    expect(onSwitch).toHaveBeenCalledTimes(2);
  });

  it('fullscreen=false: to‘liq ekrandan chiqish sanalmaydi (ixtiyoriy to‘liq ekran)', () => {
    const onSwitch = vi.fn();
    renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
    fsm.leave();
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('active=false yoki unmount: sanalmaydi', () => {
    const onSwitch = vi.fn();
    const { rerender, unmount } = renderHook(({ active }) => useTabSwitchTracker({ active, onSwitch, fullscreen: true }), { initialProps: { active: false } });
    fsm.leave();
    expect(onSwitch).not.toHaveBeenCalled();
    fsm.enter();
    rerender({ active: true });
    unmount();
    fsm.leave();
    expect(onSwitch).not.toHaveBeenCalled();
  });

  describe('sahifa yuklanishi/yangilanishi chiqish emas', () => {
    it('beforeunload dan keyingi blur/visibility/fullscreen sanalmaydi', () => {
      const fs = mockFullscreen();
      const onSwitch = vi.fn();
      renderHook(() => useTabSwitchTracker({ active: true, onSwitch, fullscreen: true }));
      window.dispatchEvent(new Event('beforeunload'));
      hide();
      fs.leave();
      expect(onSwitch).not.toHaveBeenCalled();
      fs.restore();
    });

    it('pagehide dan keyingi hodisalar sanalmaydi', () => {
      const onSwitch = vi.fn();
      renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
      window.dispatchEvent(new Event('pagehide'));
      hide();
      expect(onSwitch).not.toHaveBeenCalled();
    });

    it('beforeunload dialogida "Qolish": fokus qaytgach haqiqiy chiqish yana sanaladi', () => {
      const onSwitch = vi.fn();
      renderHook(() => useTabSwitchTracker({ active: true, onSwitch }));
      window.dispatchEvent(new Event('beforeunload'));
      hide(); // dialog tufayli blur
      show(); // "Qolish"
      vi.advanceTimersByTime(2000);
      hide();
      expect(onSwitch).toHaveBeenCalledTimes(1);
    });
  });
});
