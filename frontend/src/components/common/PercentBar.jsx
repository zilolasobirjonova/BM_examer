import { percentTone } from '../../utils/results';
import './PercentBar.css';

/**
 * Foiz ko'rsatkichi: raqam (matn) + bezak chiziq. Chiziq `aria-hidden` — ma'no raqamda (rangga/shaklga tayanilmaydi),
 * shuning uchun 200 qatorli jadvalda ortiqcha `progressbar` landmarklari yo'q.
 */
export default function PercentBar({ value, className = '' }) {
  const n = Number(value);
  const ok = Number.isFinite(n);
  const clamped = ok ? Math.min(100, Math.max(0, n)) : 0;
  return (
    <span className={`pbar pbar--${percentTone(n)} ${className}`.trim()}>
      <span className="pbar__text">{ok ? `${Math.round(n * 10) / 10}%` : '—'}</span>
      <span className="pbar__track" aria-hidden="true">
        <span className="pbar__fill" style={{ width: `${clamped}%` }} />
      </span>
    </span>
  );
}
