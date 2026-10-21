import Floral from './Floral';
import './State.css';

/** Bo'sh holat (ma'lumot yo'q / filtr natijasi yo'q). `title` sarlavha emas (heading ierarxiyasini buzmaslik uchun). */
export default function EmptyState({ icon = null, title, description, action = null, compact = false }) {
  return (
    <div className={`state-box ${compact ? 'state-box--compact' : ''}`}>
      {!compact && <Floral name="sprig" className="state-box__floral" />}
      {icon && (
        <span className="state-box__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <p className="state-box__title">{title}</p>
      {description && <p className="state-box__desc">{description}</p>}
      {action}
    </div>
  );
}
