import { forwardRef, useId, useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import './Input.css';
import { useT } from '../../i18n';

/**
 * label (majburiy a11y uchun), error, hint, type="password" bo'lsa ko'rsatish/yashirish tugmasi.
 */
const Input = forwardRef(function Input(
  { label, error, hint, type = 'text', id: idProp, required = false, className = '', ...rest },
  ref,
) {
  const t = useT();
  const autoId = useId();
  const id = idProp || `input-${autoId}`;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
          {required && (
            <span className="field__required" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
      )}
      <div className="field__control">
        <input
          ref={ref}
          id={id}
          className={`field__input ${isPassword ? 'field__input--has-toggle' : ''}`}
          type={isPassword && revealed ? 'text' : type}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            className="field__toggle"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? t('common.hidePassword') : t('common.showPassword')}
            aria-pressed={revealed}
          >
            {revealed ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
          </button>
        )}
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

export default Input;
