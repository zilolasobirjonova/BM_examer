import './Spinner.css';
import { useT } from '../../i18n';

/** Kichik aylanuvchi indikator. `label` ekran o'quvchilar uchun. */
export function Spinner({ size = 20, label, className = '' }) {
  const t = useT();
  return (
    <span className={`spinner ${className}`} role="status" style={{ '--spinner-size': `${size}px` }}>
      <span className="spinner__ring" aria-hidden="true" />
      <span className="sr-only">{label ?? t('common.loading')}</span>
    </span>
  );
}

/** Sahifa / bo'lim darajasidagi yuklanish holati. */
export default function Loader({ fullscreen = false, label }) {
  const t = useT();
  const text = label ?? t('common.loading');
  return (
    <div className={`loader ${fullscreen ? 'loader--fullscreen' : ''}`}>
      <Spinner size={40} label={text} />
      <p className="loader__text" aria-hidden="true">
        {text}
      </p>
    </div>
  );
}
