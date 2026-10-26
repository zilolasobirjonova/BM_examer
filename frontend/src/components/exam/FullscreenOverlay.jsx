import { useEffect, useRef } from 'react';
import { FiMaximize } from 'react-icons/fi';
import useInertOthers from '../../hooks/useInertOthers';
import Button from '../common/Button';
import { useT } from '../../i18n';

/**
 * To'liq ekran talab qilinadigan testda to'liq ekranda bo'lmaganda savollar USTIDAN chiqadigan bloklovchi oyna.
 * Taymer to'xtamaydi (server vaqti), vaqt tugasa ota komponent bu oynani olib tashlaydi va avto-topshirish davom etadi.
 * `left` — foydalanuvchi to'liq ekrandan chiqib ketgan (aniq ogohlantirish); aks holda (masalan sahifa yangilangan) oddiy taklif.
 * `denied` — brauzer to'liq ekranga o'tishni rad etdi (yoki javob bermadi): o'quvchi testni boshlay olmay qolmasligi uchun
 * `onSkip` bilan "To'liq ekransiz davom etish" taklif etiladi (oynadan chiqishlar baribir hisoblanadi va o'qituvchiga ko'rinadi).
 */
export default function FullscreenOverlay({ left = false, switches = 0, denied = false, onEnter, onSkip }) {
  const t = useT();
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
        <h2 id="fs-title">{left ? t('exam.fullscreen.leftTitle') : t('exam.fullscreen.enterTitle')}</h2>
        <p id="fs-desc">
          {left
            ? t('exam.fullscreen.leftDesc', { switches: switches > 0 ? ` ${t('exam.fullscreen.switchesTotal', { count: switches })}` : '' })
            : t('exam.fullscreen.enterDesc')}{' '}
          {t('exam.fullscreen.timeNote')}
        </p>
        {denied && (
          <p className="take__lock-error" role="alert">
            {t('exam.fullscreen.denied')}
            {onSkip ? ` ${t('exam.fullscreen.deniedSkip')}` : ''}
          </p>
        )}
        <div className="take__lock-actions">
          <Button ref={buttonRef} variant="primary" icon={<FiMaximize aria-hidden="true" />} onClick={onEnter}>
            {t('exam.fullscreen.enter')}
          </Button>
          {denied && onSkip && (
            <Button variant="secondary" onClick={onSkip}>
              {t('exam.fullscreen.skip')}
            </Button>
          )}
        </div>
        {denied && onSkip && <p className="take__lock-note">{t('exam.fullscreen.skipNote')}</p>}
      </div>
    </div>
  );
}
