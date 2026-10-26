import { useEffect, useRef } from 'react';
import { FiAlertTriangle, FiLogOut, FiMaximize, FiPlayCircle } from 'react-icons/fi';
import useInertOthers from '../../hooks/useInertOthers';
import { formatPercent } from '../../utils/labels';
import { pointsLabel, scoreLabel } from '../../utils/formatScore';
import { useI18n } from '../../i18n';
import Button from '../common/Button';
import './LeaveOverlays.css';

/** Header chipi: "Chiqishlar: 1/2". Limit yaqinlashganda (qolgan 1) sariq, yetganda qizil — ikonka va matn bilan. */
export function LeaveChip({ count, limit }) {
  const { t } = useI18n();
  const remaining = Math.max(0, limit - count);
  const level = remaining === 0 ? 'danger' : count > 0 && remaining === 1 ? 'warn' : '';
  return (
    <span className={`leave-chip ${level ? `leave-chip--${level}` : ''}`.trim()} title={t('exam.leave.chipTitle')}>
      {level ? <FiAlertTriangle aria-hidden="true" /> : <FiLogOut aria-hidden="true" />}
      <span>
        <span className="sr-only">{t('exam.leave.chipSr')}</span>
        <span aria-hidden="true">{t('exam.leave.chipLabel')}</span>
        {count}/{limit}
      </span>
    </span>
  );
}

/**
 * Imtihon oynasidan chiqildi (limitga YETMAGAN): ekranni to'sadigan ogohlantirish. Taymer to'xtamaydi.
 * Fokus "Davom etish" tugmasiga; orqadagi sahifa inert; yopilganda fokus oldingi elementga qaytadi.
 * `onContinue` FOYDALANUVCHI AMALI ichida chaqiriladi (to'liq ekranga qaytish urinishi shu yerda).
 */
export function LeaveWarningModal({ remaining, onContinue, fullscreen = false }) {
  const { t, tx } = useI18n();
  const ref = useRef(null);
  const buttonRef = useRef(null);
  useInertOthers(ref);
  useEffect(() => {
    const previous = document.activeElement;
    buttonRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, []);

  return (
    <div className="take__lock" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-desc" ref={ref}>
      <div className="take__lock-card">
        <span className="take__lock-icon leave-lock__icon--warn" aria-hidden="true">
          <FiAlertTriangle />
        </span>
        <h2 id="leave-title">{t('exam.leave.warnTitle')}</h2>
        <p id="leave-desc">
          {tx('exam.leave.warnDesc', {
            times: <strong>{t('exam.leave.times', { count: remaining })}</strong>,
            auto: <strong>{t('exam.leave.autoFinish')}</strong>,
          })}
        </p>
        <p>{fullscreen ? t('exam.leave.warnBodyFs') : t('exam.leave.warnBody')}</p>
        <Button ref={buttonRef} variant="primary" icon={fullscreen ? <FiMaximize aria-hidden="true" /> : <FiPlayCircle aria-hidden="true" />} onClick={onContinue}>
          {t('exam.leave.continue')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Limitga yetildi: server urinishni YAKUNLADI. Bloklovchi oyna; javoblar/taymer to'xtagan. Natija (bo'lsa) qisqa ko'rsatiladi
 * (ball/foiz har doim ko'rinadi; to'g'ri javoblar qulfi natija sahifasida alohida). "Natijani ko'rish" — submit natijasi bilan bir xil yo'l.
 */
export function AutoSubmittedOverlay({ result, count, limit, onView }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const buttonRef = useRef(null);
  useInertOthers(ref);
  useEffect(() => {
    buttonRef.current?.focus();
  }, []);
  const hasScore = result && result.percentage != null && result.score != null;

  return (
    <div className="take__lock" role="alertdialog" aria-modal="true" aria-labelledby="autosub-title" aria-describedby="autosub-desc" ref={ref}>
      <div className="take__lock-card">
        <span className="take__lock-icon leave-lock__icon--danger" aria-hidden="true">
          <FiAlertTriangle />
        </span>
        <h2 id="autosub-title">{t('exam.leave.autoTitle')}</h2>
        <p id="autosub-desc">
          {t('exam.leave.autoDesc', { counts: count != null && limit ? ` (${count}/${limit})` : '' })}
        </p>
        {hasScore && (
          <p className="leave-lock__result">
            {t('exam.leave.result', {
              score: result.max_score != null ? scoreLabel(result.score, result.max_score) : pointsLabel(result.score),
              percent: formatPercent(result.percentage),
            })}
          </p>
        )}
        <Button ref={buttonRef} variant="primary" onClick={onView}>
          {t('exam.leave.viewResult')}
        </Button>
      </div>
    </div>
  );
}
