import { useId } from 'react';
import { Checkbox } from '../common';
import './Classes.css';

/**
 * Sinflarni ko'p tanlash (checkbox ro'yxati): `fieldset/legend`, har katak o'z yorlig'i bilan, tanlangan soni `aria-live`
 * hududida e'lon qilinadi, "Hammasini belgilash / Tozalash". Qiymat — id'lar (matn) massivi.
 * classes: [{ id, name, students_count? }]; `onChange(ids)`.
 */
export default function ClassPicker({ legend = 'Sinflar', classes, value, onChange, disabled = false, error, hint, hideLegend = false }) {
  const baseId = useId();
  const selected = new Set(value.map(String));
  const describedBy = [error && `${baseId}-error`, hint && `${baseId}-hint`].filter(Boolean).join(' ') || undefined;

  const toggle = (id) => {
    const key = String(id);
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    // Tartib — ro'yxat tartibi (barqaror payload)
    onChange(classes.map((c) => String(c.id)).filter((k) => next.has(k)));
  };

  return (
    <fieldset className={`class-picker ${error ? 'is-error' : ''}`} disabled={disabled} aria-describedby={describedBy}>
      <legend className={hideLegend ? 'sr-only' : 'class-picker__legend'}>{legend}</legend>
      {classes.length > 3 && !disabled && (
        <div className="class-picker__bulk">
          <button type="button" className="link-btn class-picker__link" onClick={() => onChange(classes.map((c) => String(c.id)))}>
            Hammasini belgilash
          </button>
          <button type="button" className="link-btn class-picker__link" onClick={() => onChange([])}>
            Tozalash
          </button>
        </div>
      )}
      <ul className="class-picker__list">
        {classes.map((c) => (
          <li key={c.id}>
            <Checkbox
              label={c.name}
              hint={c.students_count != null ? `${c.students_count} ta o'quvchi` : undefined}
              checked={selected.has(String(c.id))}
              onChange={() => toggle(c.id)}
            />
          </li>
        ))}
      </ul>
      <p className="class-picker__count" aria-live="polite">
        Tanlangan: {selected.size} ta
      </p>
      {hint && !error && (
        <p id={`${baseId}-hint`} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${baseId}-error`} className="field__error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
