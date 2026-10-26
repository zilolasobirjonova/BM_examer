import { useId } from 'react';
import { FiCheck } from 'react-icons/fi';
import { Button } from '../common';
import { GRADES, formatGrades } from '../../utils/grades';
import { useT } from '../../i18n';
import './Grades.css';

/**
 * Test uchun "Sinf darajalari": 1-11 chip-checkboxlar (role="group", har chip — haqiqiy checkbox: Tab + Space).
 * Boshqariladigan: `value` — butun sonlar ro'yxati, `onChange(next)` (saralangan). Bo'sh = cheklanmagan.
 * Tanlanganlik rangga tayanmaydi: belgilangan chipda "✓" ikonka bor, pastda matnli xulosa.
 */
export default function GradePicker({ value, onChange, disabled = false, error, idPrefix, legend, hint }) {
  const t = useT();
  const auto = useId();
  const id = idPrefix || `grades-${auto}`;
  const selected = new Set(value);
  const toggle = (g) => {
    const next = new Set(selected);
    if (next.has(g)) next.delete(g);
    else next.add(g);
    onChange([...next].sort((a, b) => a - b));
  };
  const describedBy = [`${id}-summary`, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div className="grade-picker">
      <span className="grade-picker__legend" id={`${id}-legend`}>
        {legend ?? t('grades.picker.legend')}
      </span>
      <div role="group" aria-labelledby={`${id}-legend`} aria-describedby={describedBy}>
        <ul className="grade-picker__chips">
          {GRADES.map((g) => (
            <li key={g}>
              <label className="grade-chip">
                <input type="checkbox" className="grade-chip__input" checked={selected.has(g)} onChange={() => toggle(g)} disabled={disabled} />
                <span className="grade-chip__box">
                  {selected.has(g) && <FiCheck aria-hidden="true" />}
                  <span aria-hidden="true">{g}</span>
                  <span className="sr-only">{t('grades.single', { n: g })}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      {!disabled && (
        <div className="grade-picker__tools">
          <Button variant="secondary" size="sm" onClick={() => onChange([...GRADES])} disabled={selected.size === GRADES.length}>
            {t('grades.picker.all')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onChange([])} disabled={selected.size === 0}>
            {t('grades.picker.clear')}
          </Button>
        </div>
      )}
      <p className="grade-picker__summary" id={`${id}-summary`} aria-live="polite">
        {selected.size === 0 ? t('grades.picker.none') : t('grades.picker.selected', { list: formatGrades([...selected]) })}
      </p>
      {hint && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
