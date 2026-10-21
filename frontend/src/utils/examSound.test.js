import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOUND_KEY, loadSoundPref, playBeeps, primeAudio, resetAudioForTests, saveSoundPref } from './examSound';

function installAudio({ state = 'running', throwOnCreate = false } = {}) {
  const osc = { type: '', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  const ctx = {
    state,
    currentTime: 0,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: vi.fn(() => osc),
    createGain: vi.fn(() => gain),
  };
  const Ctor = vi.fn(function Ctor() {
    if (throwOnCreate) throw new Error('no audio');
    return ctx;
  });
  window.AudioContext = Ctor;
  return { ctx, osc, Ctor };
}

beforeEach(() => {
  localStorage.clear();
  resetAudioForTests();
  delete window.AudioContext;
  delete window.webkitAudioContext;
});
afterEach(() => vi.restoreAllMocks());

describe('examSound', () => {
  it('tanlov default o‘chiq; saqlanadi; storage xatosiga chidamli', () => {
    expect(loadSoundPref()).toBe(false);
    saveSoundPref(true);
    expect(localStorage.getItem(SOUND_KEY)).toBe('1');
    expect(loadSoundPref()).toBe(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('x');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('x');
    });
    expect(loadSoundPref()).toBe(false);
    expect(() => saveSoundPref(true)).not.toThrow();
  });

  it('primeAudio kontekst yaratadi va to‘xtatilgan bo‘lsa resume qiladi; playBeeps N ta signal rejalashtiradi', () => {
    const { ctx, osc } = installAudio({ state: 'suspended' });
    expect(primeAudio()).toBe(true);
    expect(ctx.resume).toHaveBeenCalled();
    expect(playBeeps(3)).toBe(true);
    expect(osc.start).toHaveBeenCalledTimes(3);
  });

  it('AudioContext yo‘q yoki yaratishda xato — jim yiqiladi (false), xato otmaydi', () => {
    expect(primeAudio()).toBe(false);
    expect(playBeeps(1)).toBe(false);
    installAudio({ throwOnCreate: true });
    expect(primeAudio()).toBe(false);
    expect(playBeeps(2)).toBe(false);
  });

  it('prime qilinmasa (foydalanuvchi harakati bo‘lmasa) ovoz chiqmaydi', () => {
    const { osc } = installAudio();
    expect(playBeeps(1)).toBe(false);
    expect(osc.start).not.toHaveBeenCalled();
  });
});
