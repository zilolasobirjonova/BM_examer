import { useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import './ConfirmModal.css';

/**
 * Tasdiqlash oynasi (ayniqsa xavfli amallar uchun).
 *
 * onConfirm — async funksiya. Rad etilsa (throw) oyna ochiq qoladi va xato matni `role="alert"` bilan
 * ko'rsatiladi (`getErrorMessage(err)` yoki err.message). Resolve bo'lsa oyna yopilishi — chaqiruvchi mas'uliyati
 * (`open` ni false qiladi). Yuklanish paytida Esc/backdrop/Bekor qilish bloklanadi.
 * children — oqibatlar tavsifi.
 */
function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Tasdiqlash',
  cancelLabel = 'Bekor qilish',
  danger = false,
  onConfirm,
  onCancel,
  getErrorMessage,
}) {
  const [state, setState] = useState({ busy: false, error: '' });

  const close = () => {
    if (state.busy) return;
    setState({ busy: false, error: '' });
    onCancel?.();
  };

  const confirm = async () => {
    setState({ busy: true, error: '' });
    try {
      await onConfirm();
      setState({ busy: false, error: '' });
    } catch (err) {
      setState({ busy: false, error: (getErrorMessage ? getErrorMessage(err) : err?.message) || "Amalni bajarib bo'lmadi." });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="sm"
      closeOnBackdrop={!state.busy}
      closeOnEsc={!state.busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={state.busy}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={state.busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="confirm-modal__body">{children}</div>
      {state.error && (
        <p className="confirm-modal__error" role="alert">
          {state.error}
        </p>
      )}
    </Modal>
  );
}

export default function ConfirmModal(props) {
  // Har ochilishda yangi holat (avvalgi xato/yuklanish qolib ketmasin).
  if (!props.open) return null;
  return <ConfirmDialog {...props} />;
}
