import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import Modal from './Modal';

describe('Modal (Bosqich 4 tuzatishlari)', () => {
  it('boshlang‘ich fokus: tanadagi birinchi forma maydoniga (yopish tugmasiga emas)', () => {
    render(
      <Modal open onClose={() => {}} title="Forma">
        <input aria-label="Nomi" />
      </Modal>,
    );
    expect(screen.getByLabelText('Nomi')).toHaveFocus();
  });

  it('[data-autofocus] elementi ustuvor', () => {
    render(
      <Modal open onClose={() => {}} title="Forma">
        <input aria-label="Birinchi" />
        <button type="button" data-autofocus>
          Tanlangan
        </button>
      </Modal>,
    );
    expect(screen.getByRole('button', { name: 'Tanlangan' })).toHaveFocus();
  });

  it('maydon bo‘lmasa birinchi fokuslanadigan element (Yopish)', () => {
    render(
      <Modal open onClose={() => {}} title="Tasdiq">
        <p>Matn</p>
      </Modal>,
    );
    expect(screen.getByRole('button', { name: 'Yopish' })).toHaveFocus();
  });

  it('dialog ichida banner/contentinfo landmark yaratilmaydi (header/footer teglari ishlatilmaydi)', () => {
    render(
      <Modal open onClose={() => {}} title="Forma" footer={<button type="button">OK</button>}>
        <p>Matn</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('header, footer')).toBeNull();
  });
});
