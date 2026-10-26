import useCountdown from '../../hooks/useCountdown';
import { formatDuration } from '../../utils/formatDate';
import './Timer.css';
import { useT } from '../../i18n';

/**
 * Ortga hisob taymeri.
 *  - `seconds`: shu qadar soniyadan boshlab hisoblaydi, yoki
 *  - `expiresAt`: tugash vaqti (ISO / ms, SERVER soati). `serverOffsetMs` = serverNow - Date.now()
 *    bilan mijoz soatining og'ishi tuzatiladi.
 *  - `onExpire`: muddat tugaganda BIR marta chaqiriladi.
 *  - `warnAt`: shu soniyadan kam qolsa ogohlantirish rangi (default 60).
 */
export default function Timer({ seconds, expiresAt, serverOffsetMs = 0, onExpire, warnAt = 60, className = '' }) {
  const t = useT();
  const { remainingSeconds, expired } = useCountdown({ seconds, expiresAt, serverOffsetMs, onExpire });
  const state = expired ? 'expired' : remainingSeconds <= warnAt ? 'warning' : 'ok';

  return (
    <span className={`timer timer--${state} ${className}`} role="timer" aria-label={t('common.remainingTime')}>
      <span className="timer__value">{formatDuration(remainingSeconds)}</span>
    </span>
  );
}
