import { forwardRef, useId } from 'react';
import './Switch.css';

/**
 * Yoqish/o'chirish (toggle). Pastda — haqiqiy `<input type="checkbox" role="switch">`: klaviatura (Space), fokus va
 * ekran o'quvchi (holat "yoqilgan/o'chirilgan") brauzer tomonidan ta'minlanadi. Holat rang bilan birga
 * tutqich holati (chap/o'ng) va izoh matni bilan ham beriladi.
 * `onChange(checked: boolean)`.
 */
const Switch = forwardRef(function Switch({ label, hint, checked, onChange, disabled = false, id: idProp, className = '', ...rest }, ref) {
  const autoId = useId();
  const id = idProp || `switch-${autoId}`;
  return (
    <div className={`switch ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <span className="switch__control">
        <input
          ref={ref}
          id={id}
          type="checkbox"
          role="switch"
          className="switch__input"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange?.(e.target.checked)}
          {...rest}
        />
        <span className="switch__track" aria-hidden="true">
          <span className="switch__thumb" />
        </span>
      </span>
      <div className="switch__text">
        <label htmlFor={id} className="switch__label">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="field__hint">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
});

export default Switch;
