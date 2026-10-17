import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable from './DataTable';

const COLUMNS = [
  { key: 'name', header: 'Nomi', sortable: true },
  { key: 'age', header: 'Yosh', sortable: true, sortKey: 'age' },
  { key: 'link', header: 'Havola', render: (r) => <a href={`#${r.id}`}>Ochish {r.name}</a> },
  { key: 'actions', header: 'Amallar', hideHeader: true, render: () => <button type="button">Amal</button> },
];
const ROWS = [
  { id: 1, name: 'Ali', age: 20 },
  { id: 2, name: 'Vali', age: 30 },
];

const setup = (props = {}) => render(<DataTable caption="Odamlar" columns={COLUMNS} rows={ROWS} {...props} />);

describe('DataTable', () => {
  it('caption, sarlavhalar va qatorlarni chiqaradi; scroll hududi nomli va fokuslanadi', () => {
    setup();
    const table = screen.getByRole('table', { name: 'Odamlar' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    const region = screen.getByRole('region', { name: 'Odamlar' });
    expect(region).toHaveAttribute('tabindex', '0');
  });

  it('hideHeader ustun sarlavhasi sr-only matn bilan saqlanadi', () => {
    setup();
    expect(screen.getByRole('columnheader', { name: 'Amallar' })).toBeInTheDocument();
  });

  it('aria-sort: tartiblangan ustunda ascending/descending, qolgan sortable ustunlarda none', () => {
    const { rerender } = setup({ ordering: 'name' });
    expect(screen.getByRole('columnheader', { name: 'Nomi' })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: 'Yosh' })).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByRole('columnheader', { name: 'Havola' })).not.toHaveAttribute('aria-sort');
    rerender(<DataTable caption="Odamlar" columns={COLUMNS} rows={ROWS} ordering="-name" />);
    expect(screen.getByRole('columnheader', { name: 'Nomi' })).toHaveAttribute('aria-sort', 'descending');
  });

  it('sarlavha tugmasi: birinchi bosish o‘sish, tartiblangan bo‘lsa kamayish', async () => {
    const onOrderingChange = vi.fn();
    const { rerender } = setup({ ordering: '-created_at', onOrderingChange });
    await userEvent.click(screen.getByRole('button', { name: 'Yosh' }));
    expect(onOrderingChange).toHaveBeenLastCalledWith('age');
    rerender(<DataTable caption="Odamlar" columns={COLUMNS} rows={ROWS} ordering="age" onOrderingChange={onOrderingChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Yosh' }));
    expect(onOrderingChange).toHaveBeenLastCalledWith('-age');
  });

  it('klaviatura bilan tartiblash (Enter)', async () => {
    const onOrderingChange = vi.fn();
    setup({ onOrderingChange });
    screen.getByRole('button', { name: 'Nomi' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onOrderingChange).toHaveBeenCalledWith('name');
  });

  it('birinchi yuklashda skeleton qatorlar (qator ma‘lumoti yo‘q) va status e‘loni', () => {
    const { container } = render(<DataTable caption="Odamlar" columns={COLUMNS} rows={[]} loading skeletonRows={3} />);
    expect(container.querySelectorAll('.data-table__skeleton-row')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
    expect(container.querySelector('.data-table')).toHaveAttribute('aria-busy', 'true');
  });

  it('qayta yuklashda eski qatorlar saqlanadi (is-refreshing, aria-busy)', () => {
    const { container } = setup({ loading: true });
    expect(screen.getByText('Ali')).toBeInTheDocument();
    expect(container.querySelector('.data-table')).toHaveClass('is-refreshing');
    expect(container.querySelector('.data-table__skeleton-row')).toBeNull();
  });

  it('bo‘sh va yuklanmayotgan bo‘lsa emptyContent', () => {
    render(<DataTable caption="Odamlar" columns={COLUMNS} rows={[]} emptyContent={<p>Hech narsa yo‘q</p>} />);
    expect(screen.getByText('Hech narsa yo‘q')).toBeInTheDocument();
  });

  it('qatorni bosish onRowClick ni chaqiradi, ichidagi havola/tugma bosilsa chaqirilmaydi', async () => {
    const onRowClick = vi.fn();
    setup({ onRowClick });
    await userEvent.click(screen.getByText('Vali', { selector: 'td' }));
    expect(onRowClick).toHaveBeenCalledWith(ROWS[1]);
    onRowClick.mockClear();
    await userEvent.click(screen.getAllByRole('button', { name: 'Amal' })[0]);
    await userEvent.click(screen.getByRole('link', { name: 'Ochish Ali' }));
    expect(onRowClick).not.toHaveBeenCalled();
  });
});
