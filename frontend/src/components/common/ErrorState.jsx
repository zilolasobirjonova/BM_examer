import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import Button from './Button';
import { useT } from '../../i18n';
import './State.css';

/**
 * Xato holati: role="alert" (ekran o'quvchiga darhol e'lon qilinadi) + "Qayta urinish" tugmasi.
 * `onRetry` berilmasa tugma ko'rsatilmaydi.
 */
export default function ErrorState({ message, title, onRetry, retryLabel, compact = false }) {
  const t = useT();
  return (
    <div className={`state-box state-box--error ${compact ? 'state-box--compact' : ''}`} role="alert">
      <span className="state-box__icon" aria-hidden="true">
        <FiAlertTriangle />
      </span>
      <p className="state-box__title">{title ?? t('common.loadFailedTitle')}</p>
      {message && <p className="state-box__desc">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
          {retryLabel ?? t('common.retry')}
        </Button>
      )}
    </div>
  );
}
