import { FiRefreshCw, FiWifiOff } from 'react-icons/fi';
import Button from '../common/Button';
import { useI18n } from '../../i18n';
import './Exam.css';

/**
 * Ulanish muammosi banneri. `offline` — brauzer offline; `problem` — saqlash so'rovlari muvaffaqiyatsiz (qayta uriniladi).
 * Hech biri bo'lmasa hech narsa chiqmaydi. `role="alert"`: darhol e'lon qilinadi (javob yo'qolishi xavfi).
 */
export default function ConnectionBanner({ offline = false, problem = false, unsaved = 0, onRetry }) {
  const { t, tx } = useI18n();
  if (!offline && !problem) return null;
  return (
    <div className="exam-banner exam-banner--danger" role="alert">
      <FiWifiOff className="exam-banner__icon" aria-hidden="true" />
      <div className="exam-banner__text">
        {tx('exam.connection.main', {
          title: <strong>{t('exam.connection.title')}</strong>,
          unsaved: unsaved > 0 ? ` ${t('exam.connection.unsaved', { count: unsaved })}` : '',
        })}{' '}
        {offline ? t('exam.connection.offline') : t('exam.connection.retrying')}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
          {t('exam.connection.retryNow')}
        </Button>
      )}
    </div>
  );
}
