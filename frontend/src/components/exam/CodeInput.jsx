import { forwardRef, useId } from 'react';
import { CODE_PREFIX, normalizeCodeBody } from '../../utils/testCode';
import '../common/Input.css';
import { useT } from '../../i18n';
import './Exam.css';

/**
 * Test kodi maydoni. "BM-" prefiksi maydonning yonida o'zgarmas ko'rsatiladi (foydalanuvchi faqat 6 belgini yozadi);
 * kiritilgan matn avtomatik katta harfga o'tadi, probel/chiziqcha/boshqa belgilar tozalanadi, to'liq kod ("bm-a1b2c3")
 * joylashtirilsa prefiks olib tashlanadi. `value` — prefikssiz tana (normalizeCodeBody natijasi).
 */
const CodeInput = forwardRef(function CodeInput({ value, onChange, label, error, hint, id: idProp, disabled = false, ...rest }, ref) {
  const t = useT();
  const autoId = useId();
  const id = idProp || `code-${autoId}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error && errorId, !error && hint !== null && hintId].filter(Boolean).join(' ') || undefined;
  const hintText = hint === undefined ? t('exam.code.hint', { prefix: CODE_PREFIX, example: `${CODE_PREFIX}A1B2C3` }) : hint;

  return (
    <div className={`field code-field ${error ? 'field--error' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label ?? t('exam.code.label')}
      </label>
      <div className="code-input">
        <span className="code-input__prefix" aria-hidden="true">
          {CODE_PREFIX}
        </span>
        <input
          ref={ref}
          id={id}
          type="text"
          className="field__input code-input__field"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(normalizeCodeBody(e.target.value))}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="A1B2C3"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
      </div>
      {!error && hint !== null && (
        <p id={hintId} className="field__hint">
          {hintText}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});

export default CodeInput;
