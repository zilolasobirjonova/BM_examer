import { useId } from 'react';
import MathRenderer from '../common/MathRenderer';
import { plainMathLabel } from '../../utils/plainMath';
import './Exam.css';

/**
 * Javob variantlari: bitta javob (single / true_false) — radio, bir nechta (multiple) — checkbox.
 * `fieldset` + `legend`; `selected` — tanlangan variant id'lari; `onChange(nextIds)`.
 * Tartib serverdan keladi (aralashtirilgan bo'lishi mumkin) — QAYTA TARTIBLANMAYDI.
 */
export default function ChoiceGroup({ choices, selected, multiple = false, onChange, disabled = false, legend, describedBy }) {
  const name = useId();
  const chosen = new Set(selected);

  const toggle = (id) => {
    if (multiple) onChange(chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    else onChange([id]);
  };

  return (
    <fieldset className="choice-group" disabled={disabled} aria-describedby={describedBy}>
      <legend className="choice-group__legend">{legend}</legend>
      {choices.map((c) => {
        const checked = chosen.has(c.id);
        return (
          <label key={c.id} className={`choice ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              className="choice__input"
              checked={checked}
              onChange={() => toggle(c.id)}
              aria-label={plainMathLabel(c.text) || undefined}
            />
            <span className="choice__text">
              <MathRenderer text={c.text} />
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
