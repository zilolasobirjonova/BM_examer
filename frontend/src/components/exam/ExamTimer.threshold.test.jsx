import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import ExamTimer from './ExamTimer';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const tick = (ms) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('ExamTimer: onThreshold (ovozli ogohlantirish uchun)', () => {
  it('5 daqiqa va 1 daqiqa chegarasidan o‘tganda har biri BIR marta chaqiriladi', () => {
    const onThreshold = vi.fn();
    const expiresAt = new Date(Date.now() + 302 * 1000).toISOString();
    render(<ExamTimer expiresAt={expiresAt} onThreshold={onThreshold} />);
    expect(onThreshold).not.toHaveBeenCalled();
    tick(3000); // 299 s qoldi
    expect(onThreshold).toHaveBeenCalledTimes(1);
    expect(onThreshold).toHaveBeenLastCalledWith(300);
    tick(30000);
    expect(onThreshold).toHaveBeenCalledTimes(1);
    tick(215000); // ~54 s qoldi
    expect(onThreshold).toHaveBeenCalledTimes(2);
    expect(onThreshold).toHaveBeenLastCalledWith(60);
    tick(20000);
    expect(onThreshold).toHaveBeenCalledTimes(2);
  });

  it('davom ettirishda allaqachon o‘tgan chegara uchun chaqirilmaydi', () => {
    const onThreshold = vi.fn();
    render(<ExamTimer expiresAt={new Date(Date.now() + 200 * 1000).toISOString()} onThreshold={onThreshold} />);
    tick(5000);
    expect(onThreshold).not.toHaveBeenCalled();
  });

  it('vaqt tugaganda chaqirilmaydi', () => {
    const onThreshold = vi.fn();
    render(<ExamTimer expiresAt={new Date(Date.now() + 2000).toISOString()} onThreshold={onThreshold} />);
    tick(5000);
    expect(onThreshold).not.toHaveBeenCalled();
  });
});
