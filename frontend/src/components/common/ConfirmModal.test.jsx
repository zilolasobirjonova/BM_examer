import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmModal from './ConfirmModal';
import { deferred } from '../../test/renderPage';

function Host({ onConfirm, getErrorMessage }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Ochish
      </button>
      <ConfirmModal
        open={open}
        danger
        title="O'chirish"
        confirmLabel="Ha"
        onCancel={() => setOpen(false)}
        onConfirm={async () => {
          await onConfirm();
          setOpen(false);
        }}
        getErrorMessage={getErrorMessage}
      >
        <p>Oqibatlari</p>
      </ConfirmModal>
    </>
  );
}

describe('ConfirmModal', () => {
  it('yopiq bo‘lsa hech narsa; ochiq bo‘lsa dialog nomi va oqibat matni', async () => {
    render(<Host onConfirm={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    expect(screen.getByRole('dialog', { name: "O'chirish" })).toBeInTheDocument();
    expect(screen.getByText('Oqibatlari')).toBeInTheDocument();
  });

  it('Bekor qilish yopadi va fokus ochgan tugmaga qaytadi', async () => {
    const onConfirm = vi.fn();
    render(<Host onConfirm={onConfirm} />);
    const opener = screen.getByRole('button', { name: 'Ochish' });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(opener).toHaveFocus();
  });

  it('tasdiqlash onConfirm ni chaqiradi va muvaffaqiyatda yopiladi', async () => {
    const onConfirm = vi.fn().mockResolvedValue();
    render(<Host onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ha' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('xatoda oyna ochiq qoladi va xato role=alert bilan chiqadi; qayta urinish mumkin', async () => {
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error('Band')).mockResolvedValue();
    render(<Host onConfirm={onConfirm} getErrorMessage={(e) => `Xato: ${e.message}`} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Xato: Band');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ha' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('yuklanayotganda Esc va Bekor qilish bloklanadi', async () => {
    const d = deferred();
    render(<Host onConfirm={() => d.promise} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ha' }));
    const confirmBtn = document.querySelector('.modal__footer .btn--danger');
    expect(confirmBtn).toBeDisabled();
    expect(confirmBtn).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    d.resolve();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('qayta ochilganda eski xato ko‘rinmaydi', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('Band'));
    render(<Host onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ha' }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
