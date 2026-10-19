import { useEffect, useRef } from 'react';
import { FiMaximize } from 'react-icons/fi';
import useInertOthers from '../../hooks/useInertOthers';
import Button from '../common/Button';

/**
 * To'liq ekran talab qilinadigan testda to'liq ekranda bo'lmaganda savollar USTIDAN chiqadigan bloklovchi oyna.
 * Taymer to'xtamaydi (server vaqti), vaqt tugasa ota komponent bu oynani olib tashlaydi va avto-topshirish davom etadi.
 * `left` — foydalanuvchi to'liq ekrandan chiqib ketgan (aniq ogohlantirish); aks holda (masalan sahifa yangilangan) oddiy taklif.
 */
export default function FullscreenOverlay({ left = false, switches = 0, denied = false, onEnter }) {
  const ref = useRef(null);
  const buttonRef = useRef(null);
  useInertOthers(ref);

  // Fokus tugmaga; yopilganda avvalgi fokuslangan element (javob variant) qaytadi.
  useEffect(() => {
    const previous = document.activeElement;
    buttonRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, []);

  return (
    <div
      className="take__lock"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="fs-title"
      aria-describedby="fs-desc"
      ref={ref}
    >
      <div className="take__lock-card">
        <span className="take__lock-icon" aria-hidden="true">
          <FiMaximize />
        </span>
        <h2 id="fs-title">{left ? "To'liq ekrandan chiqdingiz" : "Davom etish uchun to'liq ekranga o'ting"}</h2>
        <p id="fs-desc">
          {left
            ? `Bu test to'liq ekranda yechiladi. Chiqish qayd etildi${switches > 0 ? ` (jami ${switches} marta)` : ''} va o'qituvchi buni ko'radi. Davom etish uchun to'liq ekranga qayting.`
            : "Bu test to'liq ekranda yechiladi. Savollar ko'rinishi uchun to'liq ekranga o'ting."}{' '}
          Vaqt to&apos;xtamaydi.
        </p>
        {denied && (
          <p className="take__lock-error" role="alert">
            Brauzer to&apos;liq ekranga o&apos;tishga ruxsat bermadi. Yana bir bor bosib ko&apos;ring.
          </p>
        )}
        <Button ref={buttonRef} variant="primary" icon={<FiMaximize aria-hidden="true" />} onClick={onEnter}>
          To&apos;liq ekranga o&apos;tish
        </Button>
      </div>
    </div>
  );
}
