import { forwardRef, useId } from 'react';
import './FormControls.css';

/** Belgilash katagi: label bilan bog'langan, hint `aria-describedby` orqali. */
const Checkbox = forwardRef(function Checkbox({ label, hint, id: idProp, className = '', ...rest }, ref) {
  const autoId = useId();
  const id = idProp || `checkbox-${autoId}`;
  return (
    <div className={`checkbox ${className}`.trim()}>
      <input ref={ref} id={id} type="checkbox" className="checkbox__input" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      <div>
        <label htmlFor={id} className="checkbox__label">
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

export default Checkbox;
