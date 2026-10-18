import { useId } from 'react';
import './RadioGroup.css';

/**
 * Radio guruhi: `<fieldset>` + `<legend>`; strelka tugmalari brauzerning o'zida ishlaydi (bir xil `name`).
 * options: [{ value, label, description?, disabled? }]. `onChange(value)`.
 * layout: 'inline' (qisqa variantlar yonma-yon) | 'stack' (tavsifli variantlar ustma-ust).
 */
export default function RadioGroup({
  legend,
  options,
  value,
  onChange,
  name: nameProp,
  layout = 'stack',
  hint,
  error,
  required = false,
  disabled = false,
  hideLegend = false,
  className = '',
}) {
  const autoId = useId();
  const name = nameProp || `radio-${autoId}`;
  const describedBy = [error && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(' ') || undefined;

  return (
    <fieldset className={`radio-group radio-group--${layout} ${error ? 'is-error' : ''} ${className}`.trim()} disabled={disabled} aria-describedby={describedBy}>
      <legend className={hideLegend ? 'sr-only' : 'radio-group__legend'}>
        {legend}
        {required && !hideLegend && (
          <span className="field__required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </legend>
      <div className="radio-group__options">
        {options.map((opt) => {
          const optId = `${name}-${opt.value}`;
          return (
            <label key={opt.value} htmlFor={optId} className={`radio-option ${value === opt.value ? 'is-checked' : ''} ${opt.disabled ? 'is-disabled' : ''}`}>
              <input
                id={optId}
                type="radio"
                name={name}
                value={opt.value}
                className="radio-option__input"
                checked={value === opt.value}
                disabled={disabled || opt.disabled}
                aria-describedby={opt.description ? `${optId}-desc` : undefined}
                onChange={() => onChange?.(opt.value)}
              />
              <span className="radio-option__text">
                <span className="radio-option__label">{opt.label}</span>
                {opt.description && (
                  <span id={`${optId}-desc`} className="radio-option__desc">
                    {opt.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {hint && !error && (
        <p id={`${name}-hint`} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="field__error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
