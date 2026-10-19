import { afterEach, describe, expect, it } from 'vitest';
import { exitFullscreen, isFullscreenActive, isFullscreenSupported, requestFullscreen } from './fullscreen';
import { mockFullscreen } from '../test/fullscreenMock';

let restore;
afterEach(() => restore?.());

describe('fullscreen utils', () => {
  it('qo‘llab-quvvatlanmasa: supported=false, request false qaytaradi va tashlamaydi', async () => {
    ({ restore } = mockFullscreen({ enabled: false }));
    expect(isFullscreenSupported()).toBe(false);
    await expect(requestFullscreen()).resolves.toBe(false);
    await expect(exitFullscreen()).resolves.toBeUndefined();
  });

  it('request: documentElement.requestFullscreen chaqiriladi, muvaffaqiyat true', async () => {
    const m = mockFullscreen();
    restore = m.restore;
    expect(isFullscreenSupported()).toBe(true);
    await expect(requestFullscreen()).resolves.toBe(true);
    expect(m.request).toHaveBeenCalledTimes(1);
    expect(isFullscreenActive()).toBe(true);
  });

  it('rad etilgan so‘rov (promise reject) yutiladi -> false', async () => {
    const m = mockFullscreen({ rejectRequest: true });
    restore = m.restore;
    await expect(requestFullscreen()).resolves.toBe(false);
    expect(isFullscreenActive()).toBe(false);
  });

  it('sinxron tashlangan xato ham yutiladi', async () => {
    const m = mockFullscreen();
    restore = m.restore;
    m.request.mockImplementation(() => {
      throw new Error('boom');
    });
    await expect(requestFullscreen()).resolves.toBe(false);
  });

  it('exit: faqat to‘liq ekranda bo‘lsa chaqiriladi', async () => {
    const m = mockFullscreen();
    restore = m.restore;
    await exitFullscreen();
    expect(m.exit).not.toHaveBeenCalled();
    await requestFullscreen();
    await exitFullscreen();
    expect(m.exit).toHaveBeenCalledTimes(1);
    expect(isFullscreenActive()).toBe(false);
  });
});
