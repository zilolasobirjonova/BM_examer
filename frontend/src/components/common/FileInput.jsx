import { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { FiX } from 'react-icons/fi';
import './FileInput.css';

/**
 * Fayl tanlash. Pastda — haqiqiy `<input type="file">` (klaviatura, ekran o'quvchi, drag&drop brauzerda). Tanlangan
 * fayl nomini brauzer o'zi ko'rsatadi. `value` — hozirgi File (yoki null): null bo'lganda input tozalanadi.
 * `onChange(file | null)`; fayl turi/hajmini tekshirish chaqiruvchida (xato `error` orqali).
 */
const FileInput = forwardRef(function FileInput(
  { label, accept, value, onChange, error, hint, disabled = false, id: idProp, className = '', clearLabel = 'Tanlovni bekor qilish', ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp || `file-${autoId}`;
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => inputRef.current);
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;

  useEffect(() => {
    if (!value && inputRef.current && inputRef.current.value) inputRef.current.value = '';
  }, [value]);

  const clear = () => {
    if (inputRef.current) inputRef.current.value = '';
    onChange?.(null);
    inputRef.current?.focus();
  };

  return (
    <div className={`field file-input ${error ? 'field--error' : ''} ${className}`.trim()}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="file-input__row">
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          className="field__input file-input__input"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.files?.[0] ?? null)}
          {...rest}
        />
        {value && (
          <button type="button" className="file-input__clear" onClick={clear} disabled={disabled} aria-label={clearLabel}>
            <FiX aria-hidden="true" />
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

export default FileInput;
