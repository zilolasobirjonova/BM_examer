import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import Button from './Button';
import './State.css';

/**
 * Xato holati: role="alert" (ekran o'quvchiga darhol e'lon qilinadi) + "Qayta urinish" tugmasi.
 * `onRetry` berilmasa tugma ko'rsatilmaydi.
 */
export default function ErrorState({ message, title = "Ma'lumotni yuklab bo'lmadi", onRetry, retryLabel = 'Qayta urinish', compact = false }) {
  return (
    <div className={`state-box state-box--error ${compact ? 'state-box--compact' : ''}`} role="alert">
      <span className="state-box__icon" aria-hidden="true">
        <FiAlertTriangle />
      </span>
      <p className="state-box__title">{title}</p>
      {message && <p className="state-box__desc">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
