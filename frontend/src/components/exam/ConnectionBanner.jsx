import { FiRefreshCw, FiWifiOff } from 'react-icons/fi';
import Button from '../common/Button';
import './Exam.css';

/**
 * Ulanish muammosi banneri. `offline` — brauzer offline; `problem` — saqlash so'rovlari muvaffaqiyatsiz (qayta uriniladi).
 * Hech biri bo'lmasa hech narsa chiqmaydi. `role="alert"`: darhol e'lon qilinadi (javob yo'qolishi xavfi).
 */
export default function ConnectionBanner({ offline = false, problem = false, unsaved = 0, onRetry }) {
  if (!offline && !problem) return null;
  return (
    <div className="exam-banner exam-banner--danger" role="alert">
      <FiWifiOff className="exam-banner__icon" aria-hidden="true" />
      <div className="exam-banner__text">
        <strong>Ulanish muammosi</strong> — javoblaringiz hali serverga saqlanmadi
        {unsaved > 0 ? ` (${unsaved} ta savol)` : ''}. Javoblar shu qurilmada saqlanmoqda; aloqa tiklanishi bilan avtomatik yuboriladi.
        {offline ? ' Internet aloqasi yo‘q.' : ' Qayta urinilmoqda…'}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<FiRefreshCw aria-hidden="true" />} onClick={onRetry}>
          Hozir urinish
        </Button>
      )}
    </div>
  );
}
