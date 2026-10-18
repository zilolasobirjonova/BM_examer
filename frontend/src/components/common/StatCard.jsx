import { Link } from 'react-router-dom';
import Skeleton from './Skeleton';
import './StatCard.css';

/**
 * KPI kartochkasi. loading bo'lsa qiymat o'rniga skeleton (label saqlanadi).
 * `value` raqam yoki matn; `hint` — qo'shimcha izoh (masalan "so'nggi 30 kun").
 * `to` berilsa butun karta havola (<a>) bo'ladi; `attention` — e'tiborni tortuvchi ajratish (chegara).
 */
export default function StatCard({ label, value, hint, icon = null, loading = false, tone = 'primary', to, attention = false }) {
  const className = `stat-card stat-card--${tone}${to ? ' stat-card--link' : ''}${attention ? ' stat-card--attention' : ''}`;
  const content = (
    <>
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
    </>
  );
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

