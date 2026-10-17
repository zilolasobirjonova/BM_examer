import { forwardRef, useId } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import './Input.css';
import './FormControls.css';

/**
 * Native <select>. `onChange(value)` — hodisa emas, qiymatning o'zini beradi.
 * options: [{ value, label }]. hideLabel — yorliq vizual yashirin (toolbar'lar uchun), lekin ekran o'quvchiga ochiq.
 */
const Select = forwardRef(function Select(
  { label, value, onChange, options, hideLabel = false, error, hint, id: idProp, className = '', required = false, ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp || `select-${autoId}`;
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`.trim()}>
      <label className={hideLabel ? 'sr-only' : 'field__label'} htmlFor={id}>
        {label}
        {required && !hideLabel && (
          <span className="field__required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <div className="field__control">
        <select
          ref={ref}
          id={id}
          className="field__input field__select"
          value={value}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.value)}
          {...rest}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <FiChevronDown className="field__select-icon" aria-hidden="true" />
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});

export default Select;
