import Skeleton from './Skeleton';
import './StatCard.css';

/**
 * KPI kartochkasi. loading bo'lsa qiymat o'rniga skeleton (label saqlanadi).
 * `value` raqam yoki matn; `hint` — qo'shimcha izoh (masalan "so'nggi 30 kun").
 */
export default function StatCard({ label, value, hint, icon = null, loading = false, tone = 'primary' }) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      {icon && (
        <span className="stat-card__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="stat-card__body">
        <p className="stat-card__label">{label}</p>
        <p className="stat-card__value">{loading ? <Skeleton width={64} height={28} /> : (value ?? '—')}</p>
        {hint && <p className="stat-card__hint">{hint}</p>}
      </div>
    </div>
  );
}
