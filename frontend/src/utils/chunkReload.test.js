import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELOAD_FLAG, RELOAD_WINDOW_MS, isChunkLoadError, reloadOnceForChunkError } from './chunkReload';
import { installGlobalErrorHandlers } from './globalErrors';

let reload;
let originalLocation;

beforeEach(() => {
  sessionStorage.clear();
  reload = vi.fn();
  originalLocation = window.location;
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, reload } });
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  vi.restoreAllMocks();
});

describe('isChunkLoadError', () => {
  it.each([
    [new Error('Failed to fetch dynamically imported module: http://x/assets/A-1.js')],
    [new TypeError('error loading dynamically imported module')],
    [new Error('Importing a module script failed.')],
    [new Error('Loading chunk 12 failed.')],
    [Object.assign(new Error('x'), { name: 'ChunkLoadError' })],
  ])('chunk xatosi: %s', (err) => {
    expect(isChunkLoadError(err)).toBe(true);
  });
  it('oddiy xato chunk emas', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError('boshqa')).toBe(false);
  });
});

describe('reloadOnceForChunkError (cheksiz sikl yo‘q)', () => {
  it('birinchi marta reload qiladi va bayroq qo‘yadi', () => {
    expect(reloadOnceForChunkError(1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(RELOAD_FLAG)).toBe('1000000');
  });
  it('bayroq yangi bo‘lsa (reload’dan keyin ham xato) qayta reload QILMAYDI', () => {
    reloadOnceForChunkError(1_000_000);
    expect(reloadOnceForChunkError(1_000_000 + 5_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('bayroq eskirgach (keyingi deploy) yana bir marta ruxsat', () => {
    reloadOnceForChunkError(1_000_000);
    expect(reloadOnceForChunkError(1_000_000 + RELOAD_WINDOW_MS + 1)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('sessionStorage ishlamasa reload qilinmaydi (sikl xavfi)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(reloadOnceForChunkError()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('installGlobalErrorHandlers', () => {
  it('error va unhandledrejection faqat console.error ga yoziladi (toast yo‘q)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const target = new EventTarget(); // window.dispatchEvent(ErrorEvent) jsdom'da "uncaught" sifatida hisobot beradi
    const off = installGlobalErrorHandlers(target);
    target.dispatchEvent(new ErrorEvent('error', { error: new Error('x1'), message: 'x1' }));
    const ev = new Event('unhandledrejection');
    ev.reason = new Error('x2');
    target.dispatchEvent(ev);
    expect(spy).toHaveBeenCalledTimes(2);
    off();
    target.dispatchEvent(new ErrorEvent('error', { error: new Error('x3'), message: 'x3' }));
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it('vite:preloadError bir marta reload qiladi va preventDefault qiladi', () => {
    const target = new EventTarget();
    const off = installGlobalErrorHandlers(target);
    const first = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(true);
    const second = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    off();
  });
});
