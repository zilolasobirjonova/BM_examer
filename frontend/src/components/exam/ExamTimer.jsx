import { useEffect, useRef } from 'react';
import { FiAlertTriangle, FiClock } from 'react-icons/fi';
import useCountdown from '../../hooks/useCountdown';
import { DANGER_SECONDS, WARNING_SECONDS, timerLevel } from '../../utils/examTimer';
import { formatDuration } from '../../utils/formatDate';
import { useT } from '../../i18n';
import './Exam.css';

// Ekran o'quvchiga faqat shu chegaralarda e'lon qilinadi (har soniyada EMAS): 10 daq, 5 daq, 1 daq, 30 soniya.
const ANNOUNCE = [
  { at: 30, key: 'exam.timer.s30' },
  { at: 60, key: 'exam.timer.lt1m' },
  { at: 300, key: 'exam.timer.lt5m' },
  { at: 600, key: 'exam.timer.lt10m' },
];

const HINT_KEYS = { warning: 'exam.timer.hintWarning', danger: 'exam.timer.hintDanger', expired: 'exam.timer.expired' };

/**
 * Imtihon taymeri. Server vaqtiga asoslangan (`expiresAt` + `serverOffsetMs`, Date.now() farqi — fon tabda ham to'g'ri).
 * Rang + ikonka + matn bilan ogohlantiradi (faqat rangga tayanmaydi). `role="timer"` implicit aria-live=off —
 * har soniya e'lon qilinmaydi; alohida yashirin polite hudud faqat chegaralarda yangilanadi.
 * `onThreshold(seconds)` — qolgan vaqt 5 daqiqa (300) yoki 1 daqiqa (60) chegarasidan ISHLAB O'TGANDA bir marta chaqiriladi
 * (ovozli ogohlantirish uchun; davom ettirishda allaqachon o'tgan chegara uchun chaqirilmaydi).
 */
export default function ExamTimer({ expiresAt, serverOffsetMs = 0, onExpire, onThreshold }) {
  const t = useT();
  const { remainingSeconds, expired } = useCountdown({ expiresAt, serverOffsetMs, onExpire });
  const prevRef = useRef(null);
  const thresholdRef = useRef(onThreshold);
  useEffect(() => {
    thresholdRef.current = onThreshold;
  }, [onThreshold]);
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = remainingSeconds;
    if (prev == null || expired || remainingSeconds <= 0 || prev <= remainingSeconds) return;
    // Bir tickda ikkala chegara ham o'tgan bo'lsa (fon tab) — faqat eng muhimi (1 daqiqa).
    if (prev > DANGER_SECONDS && remainingSeconds <= DANGER_SECONDS) thresholdRef.current?.(DANGER_SECONDS);
    else if (prev > WARNING_SECONDS && remainingSeconds <= WARNING_SECONDS) thresholdRef.current?.(WARNING_SECONDS);
  }, [remainingSeconds, expired]);
  const level = timerLevel(remainingSeconds, expired);
  const announceKey = expired ? 'exam.timer.expired' : ANNOUNCE.find((a) => remainingSeconds <= a.at)?.key;
  const announcement = announceKey ? t(announceKey) : '';

  return (
    <div className={`exam-timer exam-timer--${level}`}>
      <span className="exam-timer__box" role="timer" aria-label={t('common.remainingTime')}>
        <FiClock aria-hidden="true" />
        <span className="exam-timer__value">{formatDuration(remainingSeconds)}</span>
      </span>
      {HINT_KEYS[level] && (
        <span className="exam-timer__hint" aria-hidden="true">
          <FiAlertTriangle /> {t(HINT_KEYS[level])}
        </span>
      )}
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  );
}
