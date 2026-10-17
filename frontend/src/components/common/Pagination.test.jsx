import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getPageItems } from '../../utils/pagination';
import Pagination from './Pagination';

describe('getPageItems', () => {
  it('7 tagacha sahifa — hammasi', () => {
    expect(getPageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it('ko‘p sahifada "…" bilan siqiladi va joriy atrofi saqlanadi', () => {
    expect(getPageItems(1, 20)).toEqual([1, 2, 'gap-20', 20]);
    expect(getPageItems(10, 20)).toEqual([1, 'gap-9', 9, 10, 11, 'gap-20', 20]);
    expect(getPageItems(20, 20)).toEqual([1, 'gap-19', 19, 20]);
  });
});

describe('Pagination', () => {
  const setup = (props = {}) => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    render(<Pagination page={2} pageSize={10} count={45} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} {...props} />);
    return { onPageChange, onPageSizeChange };
  };

  it('yozuv yo‘q bo‘lsa hech narsa chiqmaydi', () => {
    const { container } = render(<Pagination page={1} pageSize={10} count={0} onPageChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('nav landmark, joriy sahifa aria-current va xulosa', () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Sahifalash' });
    expect(within(nav).getByRole('button', { name: 'Sahifa 2' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: 'Sahifa 3' })).not.toHaveAttribute('aria-current');
    expect(nav).toHaveTextContent('11–20 / 45');
  });

  it('keyingi / oldingi / raqam tugmalari onPageChange ni chaqiradi', async () => {
    const { onPageChange } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Keyingi sahifa' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'Oldingi sahifa' }));
    expect(onPageChange).toHaveBeenLastCalledWith(1);
    await userEvent.click(screen.getByRole('button', { name: 'Sahifa 5' }));
    expect(onPageChange).toHaveBeenLastCalledWith(5);
  });

  it('chegaralarda tugmalar o‘chiq', () => {
    setup({ page: 1 });
    expect(screen.getByRole('button', { name: 'Oldingi sahifa' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Keyingi sahifa' })).toBeEnabled();
  });

  it('oxirgi sahifada "Keyingi" o‘chiq; diapazondan tashqari page qisqartiriladi', () => {
    setup({ page: 99 });
    expect(screen.getByRole('button', { name: 'Keyingi sahifa' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sahifa 5' })).toHaveAttribute('aria-current', 'page');
  });

  it('sahifa hajmi tanlagichi qiymatni raqam sifatida beradi', async () => {
    const { onPageSizeChange } = setup();
    await userEvent.selectOptions(screen.getByLabelText('Sahifada'), '50');
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it('onPageSizeChange bo‘lmasa hajm tanlagichi yo‘q; disabled hammasini o‘chiradi', () => {
    render(<Pagination page={2} pageSize={10} count={45} onPageChange={() => {}} disabled />);
    expect(screen.queryByLabelText('Sahifada')).toBeNull();
    expect(screen.getByRole('button', { name: 'Keyingi sahifa' })).toBeDisabled();
  });
});
