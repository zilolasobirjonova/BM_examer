import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import SearchInput from './SearchInput';

describe('SearchInput', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const type = (value) => fireEvent.change(screen.getByRole('searchbox', { name: 'Qidirish' }), { target: { value } });

  it('300ms debounce: tez yozishda faqat oxirgi qiymat yuboriladi', () => {
    const onChange = vi.fn();
    render(<SearchInput onChange={onChange} />);
    type('a');
    act(() => vi.advanceTimersByTime(200));
    type('ab');
    act(() => vi.advanceTimersByTime(200));
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(150));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('ab');
  });

  it('bo‘sh joylar kesiladi; o‘zgarmagan qiymat qayta yuborilmaydi', () => {
    const onChange = vi.fn();
    render(<SearchInput onChange={onChange} />);
    type('  x  ');
    act(() => vi.advanceTimersByTime(300));
    expect(onChange).toHaveBeenLastCalledWith('x');
    type('x ');
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('Enter darhol yuboradi', () => {
    const onChange = vi.fn();
    render(<SearchInput onChange={onChange} />);
    type('abc');
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('abc');
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('tozalash tugmasi darhol "" yuboradi va kutayotgan debounce bekor bo‘ladi', () => {
    const onChange = vi.fn();
    render(<SearchInput onChange={onChange} defaultValue="abc" />);
    expect(screen.getByRole('searchbox')).toHaveValue('abc');
    type('abcd');
    fireEvent.click(screen.getByRole('button', { name: 'Qidiruvni tozalash' }));
    expect(onChange).toHaveBeenCalledWith('');
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Qidiruvni tozalash' })).toBeNull();
  });

  it('unmount bo‘lsa kutayotgan taymer chaqirmaydi (memory leak yo‘q)', () => {
    const onChange = vi.fn();
    const { unmount } = render(<SearchInput onChange={onChange} />);
    type('abc');
    unmount();
    act(() => vi.advanceTimersByTime(1000));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('custom label', () => {
    render(<SearchInput onChange={() => {}} label="Fanni qidirish" />);
    expect(screen.getByRole('searchbox', { name: 'Fanni qidirish' })).toBeInTheDocument();
  });
});
