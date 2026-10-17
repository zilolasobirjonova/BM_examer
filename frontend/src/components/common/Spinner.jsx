import './Spinner.css';

/** Kichik aylanuvchi indikator. `label` ekran o'quvchilar uchun. */
export function Spinner({ size = 20, label = 'Yuklanmoqda…', className = '' }) {
  return (
    <span className={`spinner ${className}`} role="status" style={{ '--spinner-size': `${size}px` }}>
      <span className="spinner__ring" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Sahifa / bo'lim darajasidagi yuklanish holati. */
export default function Loader({ fullscreen = false, label = 'Yuklanmoqda…' }) {
  return (
    <div className={`loader ${fullscreen ? 'loader--fullscreen' : ''}`}>
      <Spinner size={40} label={label} />
      <p className="loader__text" aria-hidden="true">
        {label}
      </p>
    </div>
  );
}
