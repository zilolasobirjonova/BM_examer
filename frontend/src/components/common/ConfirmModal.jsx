import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import { extractApiError } from '../../utils/extractApiError';
import { useT } from '../../i18n';
import './ConfirmModal.css';

/**
 * Tasdiqlash oynasi (ayniqsa xavfli amallar uchun).
 *
 * onConfirm — async funksiya. Rad etilsa (throw) oyna ochiq qoladi va xato matni `role="alert"` bilan
 * ko'rsatiladi (`getErrorMessage(err)` yoki yagona `extractApiError` — tarmoq/5xx/timeout xabarlari izchil). Resolve bo'lsa oyna yopilishi — chaqiruvchi mas'uliyati
 * (`open` ni false qiladi). `onError(err)` (ixtiyoriy) — xatoni chaqiruvchiga ham beradi (masalan, xato kodiga qarab
 * dialog ichida muqobil amal ko'rsatish uchun). Yuklanish paytida Esc/backdrop/Bekor qilish bloklanadi.
 * children — oqibatlar tavsifi.
 */
function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
  getErrorMessage,
  onError,
  mobileFull = false,
}) {
  const t = useT();
  const [state, setState] = useState({ busy: false, error: '' });
  const bodyRef = useRef(null);
  const confirmRef = useRef(null);

  // Fokus boshqaruvi: yuklanayotganda tugma disabled bo'lib fokus body'ga tushmasin (matn blokida ushlanadi);
  // xato chiqqach fokus tasdiqlash tugmasida (qayta urinish uchun) — "Esc bloklangan" holatidan keyin ham.
  useEffect(() => {
    if (state.busy) bodyRef.current?.focus();
    else if (state.error) confirmRef.current?.focus();
  }, [state.busy, state.error]);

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
      onError?.(err);
      setState({ busy: false, error: (getErrorMessage ? getErrorMessage(err) : extractApiError(err, t('common.actionFailed'))) || t('common.actionFailed') });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="sm"
      mobileFull={mobileFull}
      closeOnBackdrop={!state.busy}
      closeOnEsc={!state.busy}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={state.busy}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button ref={confirmRef} variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={state.busy}>
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </>
      }
    >
      <div className="confirm-modal__body" ref={bodyRef} tabIndex={-1}>{children}</div>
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
