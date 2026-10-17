import { forwardRef, useId } from 'react';
import './Input.css';
import './FormControls.css';

/** Ko'p qatorli matn maydoni (Input bilan bir xil label/error/hint shartnomasi). */
const Textarea = forwardRef(function Textarea(
  { label, error, hint, id: idProp, required = false, rows = 3, className = '', ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp || `textarea-${autoId}`;
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`.trim()}>
      <label className="field__label" htmlFor={id}>
        {label}
        {required && (
          <span className="field__required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        className="field__input field__textarea"
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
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

export default Textarea;
