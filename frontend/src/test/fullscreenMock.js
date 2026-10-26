import { vi } from 'vitest';

/**
 * jsdom'da Fullscreen API yo'q: `document.fullscreenElement/fullscreenEnabled`, `documentElement.requestFullscreen` va
 * `document.exitFullscreen` ni taqlid qiladi. `fullscreenchange` hodisasi haqiqiy brauzerdagidek yuboriladi.
 *
 * @param {object} [opts]
 * @param {boolean} [opts.enabled=true]  document.fullscreenEnabled
 * @param {boolean} [opts.startActive=false]
 * @param {boolean} [opts.rejectRequest=false]  requestFullscreen() reject bo'ladi (brauzer rad etdi)
 * @param {boolean} [opts.hangRequest=false]  requestFullscreen() hech qachon hal bo'lmaydi (ba'zi mobil brauzer/WebView'lar)
 * @param {boolean} [opts.withoutRequest=false]  `documentElement.requestFullscreen` umuman yo'q (iPhone Safari)
 * @returns {{ request, exit, enter(), leave(), restore() }}
 *   enter()/leave() — foydalanuvchi/brauzer sabab holat o'zgarishi (masalan Esc bosildi) + `fullscreenchange`.
 */
export function mockFullscreen({ enabled = true, startActive = false, rejectRequest = false, hangRequest = false, withoutRequest = false } = {}) {
  let element = startActive ? document.documentElement : null;
  const saved = {
    enabled: Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled'),
    element: Object.getOwnPropertyDescriptor(document, 'fullscreenElement'),
    exit: Object.getOwnPropertyDescriptor(document, 'exitFullscreen'),
    request: Object.getOwnPropertyDescriptor(document.documentElement, 'requestFullscreen'),
  };
  const fire = () => document.dispatchEvent(new Event('fullscreenchange'));
  const enter = () => {
    element = document.documentElement;
    fire();
  };
  const leave = () => {
    element = null;
    fire();
  };

  const request = vi.fn(() => {
    if (hangRequest) return new Promise(() => {});
    if (rejectRequest) return Promise.reject(new TypeError('Permissions check failed'));
    enter();
    return Promise.resolve();
  });
  const exit = vi.fn(() => {
    leave();
    return Promise.resolve();
  });

  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => enabled });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, writable: true, value: exit });
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, writable: true, value: withoutRequest ? undefined : request });

  const restoreProp = (target, name, desc) => {
    if (desc) Object.defineProperty(target, name, desc);
    else delete target[name];
  };
  const restore = () => {
    restoreProp(document, 'fullscreenEnabled', saved.enabled);
    restoreProp(document, 'fullscreenElement', saved.element);
    restoreProp(document, 'exitFullscreen', saved.exit);
    restoreProp(document.documentElement, 'requestFullscreen', saved.request);
  };
  return { request, exit, enter, leave, restore };
}
