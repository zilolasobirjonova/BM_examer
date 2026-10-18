import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from './Modal';
import ConfirmModal from './ConfirmModal';
import { deferred } from '../../test/renderPage';

function Nested({ onOuterClose = vi.fn(), onInnerClose = vi.fn() }) {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOuter(true)}>
        Tashqi ochish
      </button>
      <Modal
        open={outer}
        title="Tashqi"
        onClose={() => {
          onOuterClose();
          setOuter(false);
        }}
      >
        <input aria-label="Tashqi maydon" />
        <button type="button" onClick={() => setInner(true)}>
          Ichki ochish
        </button>
      </Modal>
      <Modal
        open={inner}
        title="Ichki"
        onClose={() => {
          onInnerClose();
          setInner(false);
        }}
      >
        <input aria-label="Ichki maydon" />
      </Modal>
    </>
  );
}

describe('ichma-ich Modal', () => {
  it('Esc faqat ENG YUQORI (ichki) modalni yopadi; fokus pastdagi modal ichiga qaytadi; ikkinchi Esc tashqisini yopadi', async () => {
    const user = userEvent.setup();
    const onOuterClose = vi.fn();
    const onInnerClose = vi.fn();
    render(<Nested onOuterClose={onOuterClose} onInnerClose={onInnerClose} />);

    await user.click(screen.getByRole('button', { name: 'Tashqi ochish' }));
    expect(screen.getByLabelText('Tashqi maydon')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Ichki ochish' }));
    expect(screen.getByLabelText('Ichki maydon')).toHaveFocus();
    expect(screen.getAllByRole('dialog')).toHaveLength(2);

    await user.keyboard('{Escape}');
    expect(onInnerClose).toHaveBeenCalledTimes(1);
    expect(onOuterClose).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Tashqi' })).toBeInTheDocument();
    // fokus pastdagi modaldagi ochgan tugmaga qaytdi
    expect(screen.getByRole('button', { name: 'Ichki ochish' })).toHaveFocus();
    // body scroll hali qulflangan (tashqi ochiq)
    expect(document.body.style.overflow).toBe('hidden');

    await user.keyboard('{Escape}');
    expect(onOuterClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tashqi ochish' })).toHaveFocus();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('Tab-trap faqat eng yuqori modal ichida aylanadi', async () => {
    const user = userEvent.setup();
    render(<Nested />);
    await user.click(screen.getByRole('button', { name: 'Tashqi ochish' }));
    await user.click(screen.getByRole('button', { name: 'Ichki ochish' }));
    const inner = screen.getByRole('dialog', { name: 'Ichki' });
    for (let i = 0; i < 6; i += 1) {
      await user.tab();
      expect(inner.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(inner.contains(document.activeElement)).toBe(true);
  });

  it('body scroll qulfi: ichki yopilganda ochilishdan oldingi qiymat emas, tashqi yopilguncha qulf qoladi', async () => {
    const user = userEvent.setup();
    document.body.style.overflow = 'auto';
    render(<Nested />);
    await user.click(screen.getByRole('button', { name: 'Tashqi ochish' }));
    await user.click(screen.getByRole('button', { name: 'Ichki ochish' }));
    await user.keyboard('{Escape}');
    expect(document.body.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(document.body.style.overflow).toBe('auto');
    document.body.style.overflow = '';
  });
});

describe('Modal / ConfirmModal fokus barqarorligi', () => {
  function Host({ onConfirm }) {
    const [open, setOpen] = useState(false);
    return (
      <main>
        <button type="button" onClick={() => setOpen(true)}>
          Ochish
        </button>
        <ConfirmModal open={open} danger title="O'chirish" confirmLabel="Ha" onCancel={() => setOpen(false)} onConfirm={onConfirm}>
          <p>Oqibatlar</p>
        </ConfirmModal>
      </main>
    );
  }

  it('busy o‘zgarganda (yuklanish boshlanishi) fokus ochilish tugmasiga SAKRAMAYDI va ochiq dialog ichida qoladi', async () => {
    const user = userEvent.setup();
    const d = deferred();
    render(<Host onConfirm={() => d.promise} />);
    const opener = screen.getByRole('button', { name: 'Ochish' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Ha' }));

    const dialog = screen.getByRole('dialog');
    expect(opener).not.toHaveFocus();
    expect(dialog.contains(document.activeElement)).toBe(true);
    d.reject(new Error('x'));
    await screen.findByRole('alert');
  });

  it('xato chiqqach fokus tasdiqlash tugmasida qoladi (qayta urinish uchun)', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error('Band')).mockResolvedValue();
    render(<Host onConfirm={onConfirm} />);
    await user.click(screen.getByRole('button', { name: 'Ochish' }));
    await user.click(screen.getByRole('button', { name: 'Ha' }));
    await screen.findByRole('alert');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ha' })).toHaveFocus());
    // Enter bilan qayta urinish
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
  });

  it('closeOnEsc o‘zgarishi effektni qayta ishga tushirmaydi (fokus joyida)', async () => {
    function Toggle() {
      const [esc, setEsc] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setEsc((v) => !v)}>
            Esc almashtirish
          </button>
          <Modal open title="T" onClose={() => {}} closeOnEsc={esc}>
            <input aria-label="Maydon" />
          </Modal>
        </>
      );
    }
    render(<Toggle />);
    const field = screen.getByLabelText('Maydon');
    expect(field).toHaveFocus();
    // Modal ochiq (aria-modal) — tashqi tugmani dasturiy bosamiz
    screen.getByRole('button', { name: 'Esc almashtirish', hidden: true }).click();
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('oldingi fokuslangan element DOM dan o‘chirilgan bo‘lsa, fokus [data-focus-fallback] ga qaytadi', async () => {
    function Rows() {
      const [rows, setRows] = useState([1, 2]);
      const [target, setTarget] = useState(null);
      return (
        <main>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- DataTable scroll hududini taqlid qiladi */}
          <div data-focus-fallback tabIndex={0} aria-label="Jadval">
            {rows.map((r) => (
              <button key={r} type="button" onClick={() => setTarget(r)}>
                O&apos;chirish {r}
              </button>
            ))}
          </div>
          <ConfirmModal
            open={target !== null}
            title="Tasdiq"
            onCancel={() => setTarget(null)}
            onConfirm={async () => {
              setRows((rs) => rs.filter((x) => x !== target));
              setTarget(null);
            }}
          >
            <p>Ishonchingiz komilmi?</p>
          </ConfirmModal>
        </main>
      );
    }
    const user = userEvent.setup();
    render(<Rows />);
    await user.click(screen.getByRole('button', { name: "O'chirish 1" }));
    await user.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: "O'chirish 1" })).toBeNull();
    expect(screen.getByLabelText('Jadval')).toHaveFocus();
  });

  it('fallback ham yo‘q bo‘lsa — main ga', async () => {
    function Rows() {
      const [rows, setRows] = useState([1]);
      const [target, setTarget] = useState(null);
      return (
        <main aria-label="Asosiy">
          {rows.map((r) => (
            <button key={r} type="button" onClick={() => setTarget(r)}>
              Qator {r}
            </button>
          ))}
          <ConfirmModal
            open={target !== null}
            title="Tasdiq"
            onCancel={() => setTarget(null)}
            onConfirm={async () => {
              setRows([]);
              setTarget(null);
            }}
          >
            <p>?</p>
          </ConfirmModal>
        </main>
      );
    }
    const user = userEvent.setup();
    render(<Rows />);
    await user.click(screen.getByRole('button', { name: 'Qator 1' }));
    await user.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
