import { useEffect, useRef } from 'react';
import { FiAlertTriangle, FiLogOut, FiMaximize, FiPlayCircle } from 'react-icons/fi';
import useInertOthers from '../../hooks/useInertOthers';
import { formatPercent } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
import Button from '../common/Button';
import './LeaveOverlays.css';

/** Header chipi: "Chiqishlar: 1/2". Limit yaqinlashganda (qolgan 1) sariq, yetganda qizil — ikonka va matn bilan. */
export function LeaveChip({ count, limit }) {
  const remaining = Math.max(0, limit - count);
  const level = remaining === 0 ? 'danger' : count > 0 && remaining === 1 ? 'warn' : '';
  return (
    <span className={`leave-chip ${level ? `leave-chip--${level}` : ''}`.trim()} title="Test oynasidan chiqishlar soni / ruxsat etilgan limit">
      {level ? <FiAlertTriangle aria-hidden="true" /> : <FiLogOut aria-hidden="true" />}
      <span>
        <span className="sr-only">Oynadan chiqishlar: </span>
        <span aria-hidden="true">Chiqishlar: </span>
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
        <h2 id="leave-title">Siz imtihon oynasidan chiqdingiz</h2>
        <p id="leave-desc">
          Yana <strong>{remaining} marta</strong> chiqsangiz, test <strong>avtomatik yakunlanadi</strong>. Bu chiqish o&apos;qituvchiga ko&apos;rinadi.
        </p>
        <p>Test davom etmoqda va vaqt to&apos;xtamagan. Savollarga qayting{fullscreen ? " va to'liq ekranda qoling" : ''}; boshqa oyna yoki ilovaga o&apos;tmang.</p>
        <Button ref={buttonRef} variant="primary" icon={fullscreen ? <FiMaximize aria-hidden="true" /> : <FiPlayCircle aria-hidden="true" />} onClick={onContinue}>
          Davom etish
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
        <h2 id="autosub-title">Test avtomatik yakunlandi</h2>
        <p id="autosub-desc">
          Siz imtihon oynasidan ruxsat etilganidan ko&apos;p marta chiqdingiz{count != null && limit ? ` (${count}/${limit})` : ''}, shuning uchun test yakunlandi. Saqlangan javoblaringiz
          baholandi.
        </p>
        {hasScore && (
          <p className="leave-lock__result">
            Natija: {formatPoints(result.score)}
            {result.max_score != null ? ` / ${formatPoints(result.max_score)}` : ''} ball · {formatPercent(result.percentage)}
          </p>
        )}
        <Button ref={buttonRef} variant="primary" onClick={onView}>
          Natijani ko&apos;rish
        </Button>
      </div>
    </div>
  );
}
