import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from './Modal';

describe('Modal', () => {
  it('yopiq bo‘lsa hech narsa chiqarmaydi', () => {
    render(<Modal open={false} onClose={() => {}} title="X">ichki</Modal>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ochiq bo‘lsa dialog, sarlavha va aria-modal bilan chiqadi', () => {
    render(<Modal open onClose={() => {}} title="Sarlavha">ichki</Modal>);
    const dialog = screen.getByRole('dialog', { name: 'Sarlavha' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('ichki')).toBeInTheDocument();
  });

  it('Esc bosilganda onClose chaqiriladi, closeOnEsc=false bo‘lsa chaqirilmaydi', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Modal open onClose={onClose} title="X">a</Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<Modal open onClose={onClose} title="X" closeOnEsc={false}>a</Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('backdrop bosilganda yopiladi, dialog ichi bosilganda yopilmaydi', () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="X">a</Modal>);
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closeOnBackdrop=false bo‘lsa backdrop yopmaydi', () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="X" closeOnBackdrop={false}>a</Modal>);
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Yopish" tugmasi onClose ni chaqiradi', async () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="X">a</Modal>);
    await userEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ochilganda fokus ichkariga o‘tadi, Tab dialogdan chiqib ketmaydi', async () => {
    render(
      <Modal open onClose={() => {}} title="X" footer={<button type="button">Saqlash</button>}>
        <input aria-label="maydon" />
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    screen.getByRole('button', { name: 'Saqlash' }).focus();
    await userEvent.tab(); // oxirgi elementdan keyin -> birinchisiga qaytadi
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Yopish' }));

    await userEvent.tab({ shift: true }); // birinchidan oldin -> oxirgisiga
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Saqlash' }));
  });

  it('yopilganda fokus avvalgi elementga qaytadi va body scroll tiklanadi', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Ochish</button>
          <Modal open={open} onClose={() => setOpen(false)} title="X">a</Modal>
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Ochish' });
    await userEvent.click(opener);
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});
