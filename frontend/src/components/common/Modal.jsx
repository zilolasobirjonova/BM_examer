import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FiX } from 'react-icons/fi';
import './Modal.css';
import { useT } from '../../i18n';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Ochiq modallar steki (modul darajasida): Esc va Tab-trap faqat ENG YUQORI modalga ishlaydi.
const modalStack = [];
// Body scroll qulfi: birinchi modal ochilganda qulflanadi, oxirgisi yopilganda tiklanadi.
let savedOverflow = '';

/** Fokus tiklanadigan eng mantiqiy joy: [data-focus-fallback] (jadval/sarlavha), bo'lmasa <main>. */
function focusFallback() {
  const target = document.querySelector('[data-focus-fallback]') || document.querySelector('main');
  if (!target) return false;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus();
  return true;
}

function restoreFocus(previous) {
  // Avvalgi element hali DOM'da bo'lsa (va ko'rinadigan bo'lsa) — o'sha; aks holda (masalan, o'chirilgan qator tugmasi) mantiqiy joyga.
  if (previous && previous.isConnected && typeof previous.focus === 'function') {
    previous.focus();
    if (document.activeElement === previous) return;
  }
  focusFallback();
}

/**
 * Accessible modal: portal, Esc bilan yopish, backdrop bosilganda yopish (ixtiyoriy),
 * focus ichkarida ushlanadi (Tab aylanadi), yopilganda avvalgi element fokusi tiklanadi,
 * ochiq paytda body scroll bloklanadi. Ichma-ich modallar: Esc/Tab faqat eng yuqorisiga ta'sir qiladi,
 * u yopilganda fokus pastdagi modal ichiga qaytadi.
 *
 * `mobileFull` — tor ekranda (<=560px) oyna deyarli butun ekranni egallaydi, tugmalar ustma-ust, katta (imtihon tasdiqlari).
 *
 * Fokus va body-lock effekti FAQAT `open` ga bog'liq: `closeOnEsc`/`onClose` o'zgarishi (masalan
 * ConfirmModal'da busy) fokusni sakratmaydi — ular ref orqali o'qiladi.
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  footer = null,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEsc = true,
  mobileFull = false,
}) {
  const t = useT();
  const titleId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscRef = useRef(closeOnEsc);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeOnEscRef.current = closeOnEsc;
  }, [onClose, closeOnEsc]);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const dialog = dialogRef.current;
    const entry = { dialog };
    modalStack.push(entry);
    const isTop = () => modalStack[modalStack.length - 1] === entry;

    // Boshlang'ich fokus: [data-autofocus] -> tanasidagi birinchi forma maydoni -> birinchi fokuslanadigan element.
    const first =
      dialog?.querySelector('[data-autofocus]') ||
      dialog?.querySelector(
        '.modal__body input:not([disabled]), .modal__body select:not([disabled]), .modal__body textarea:not([disabled])',
      ) ||
      dialog?.querySelector(FOCUSABLE);
    (first || dialog)?.focus();

    if (modalStack.length === 1) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const onKeyDown = (e) => {
      if (!isTop() || e.__modalHandled) return;
      if (e.key === 'Escape') {
        e.__modalHandled = true; // pastdagi modal ayni hodisada qayta ishlamasin
        if (closeOnEscRef.current) {
          e.stopPropagation();
          onCloseRef.current?.();
        }
        return;
      }
      if (e.key === 'Tab' && dialog) {
        const items = Array.from(dialog.querySelectorAll(FOCUSABLE));
        const active = document.activeElement;
        if (items.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (!dialog.contains(active)) {
          // Fokus dialogdan tashqarida (masalan, bosilgan tugma o'chirilgani uchun body'ga tushgan).
          e.preventDefault();
          (e.shiftKey ? lastEl : firstEl).focus();
        } else if (e.shiftKey && (active === firstEl || active === dialog)) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && active === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const idx = modalStack.indexOf(entry);
      if (idx !== -1) modalStack.splice(idx, 1);
      if (modalStack.length === 0) document.body.style.overflow = savedOverflow;
      restoreFocus(previouslyFocused);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={`modal-backdrop${mobileFull ? ' modal-backdrop--tight' : ''}`}
      role="presentation"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={`modal modal--${size}${mobileFull ? ' modal--mobile-full' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        <div className="modal__header">
          {title && (
            <h2 id={titleId} className="modal__title">
              {title}
            </h2>
          )}
          <button type="button" className="modal__close" onClick={() => onClose?.()} aria-label={t('common.close')}>
            <FiX aria-hidden="true" />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
