import { useId } from 'react';
import { FiCheck } from 'react-icons/fi';
import useTheme from '../../hooks/useTheme';
import { SCHEMES, SCHEME_LABELS } from '../../utils/theme';
import './ThemeToggle.css';

/**
 * Rang sxemasi tanlovi (Ko'k-oltin / Zumrad / Pushti gul): native radio'lar (strelka tugmalari va guruh semantikasi brauzerdan).
 * Har variantda rang namunasi (chip) + MATN nomi + tanlanganda belgi (check): ma'no rangga tayanmaydi. Rejimdan (Avto/Yorug'/Qorong'i) mustaqil.
 */
export default function SchemeRadioGroup({ label = 'Rang sxemasi', heading = false, className = '' }) {
  const { scheme, setScheme } = useTheme();
  const name = useId();
  const headingId = `${name}-h`;
  return (
    <>
      {heading && (
        <p className="theme-group-label" id={headingId}>
          {label}
        </p>
      )}
      <div
        role="radiogroup"
        aria-label={heading ? undefined : label}
        aria-labelledby={heading ? headingId : undefined}
        className={`theme-opts ${className}`.trim()}
      >
        {SCHEMES.map((s) => (
          <label key={s} className="theme-opt">
            <input type="radio" name={name} value={s} checked={scheme === s} onChange={() => setScheme(s)} className="theme-opt__input" />
            <span className="theme-opt__body">
              <span className="scheme-swatch" data-scheme={s} aria-hidden="true" />
              <span className="theme-opt__text">{SCHEME_LABELS[s]}</span>
              {scheme === s && <FiCheck aria-hidden="true" className="theme-opt__check" />}
            </span>
          </label>
        ))}
      </div>
    </>
  );
}
