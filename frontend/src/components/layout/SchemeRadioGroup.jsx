import { useId } from 'react';
import { FiCheck } from 'react-icons/fi';
import useTheme from '../../hooks/useTheme';
import { SCHEMES } from '../../utils/theme';
import './ThemeToggle.css';
import { useT } from '../../i18n';

/**
 * Rang sxemasi tanlovi (Ko'k-oltin / Zumrad / Pushti gul): native radio'lar (strelka tugmalari va guruh semantikasi brauzerdan).
 * Har variantda rang namunasi (chip) + MATN nomi + tanlanganda belgi (check): ma'no rangga tayanmaydi. Rejimdan (Avto/Yorug'/Qorong'i) mustaqil.
 */
export default function SchemeRadioGroup({ label, heading = false, className = '' }) {
  const t = useT();
  const groupLabel = label ?? t('layout.theme.schemeLabel');
  const { scheme, setScheme } = useTheme();
  const name = useId();
  const headingId = `${name}-h`;
  return (
    <>
      {heading && (
        <p className="theme-group-label" id={headingId}>
          {groupLabel}
        </p>
      )}
      <div
        role="radiogroup"
        aria-label={heading ? undefined : groupLabel}
        aria-labelledby={heading ? headingId : undefined}
        className={`theme-opts ${className}`.trim()}
      >
        {SCHEMES.map((s) => (
          <label key={s} className="theme-opt">
            <input type="radio" name={name} value={s} checked={scheme === s} onChange={() => setScheme(s)} className="theme-opt__input" />
            <span className="theme-opt__body">
              <span className="scheme-swatch" data-scheme={s} aria-hidden="true" />
              <span className="theme-opt__text">{t(`layout.theme.scheme.${s}`)}</span>
              {scheme === s && <FiCheck aria-hidden="true" className="theme-opt__check" />}
            </span>
          </label>
        ))}
      </div>
    </>
  );
}
