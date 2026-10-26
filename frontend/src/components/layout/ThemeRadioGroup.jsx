import { useId } from 'react';
import { FiCheck } from 'react-icons/fi';
import useTheme from '../../hooks/useTheme';
import { THEME_MODES } from '../../utils/theme';
import { MODE_ICONS } from './themeIcons';
import { useT } from '../../i18n';
import './ThemeToggle.css';

/**
 * Rejim tanlovi (Avto / Yorug' / Qorong'i): native radio'lar (strelka tugmalari va guruh semantikasi brauzerdan).
 * Tanlangan variant rangga emas, belgi (check) va qalin yozuvga ham tayanadi. Rang sxemasidan MUSTAQIL (SchemeRadioGroup).
 * `heading` — ko'rinadigan sarlavha (aria-labelledby); aks holda faqat aria-label.
 */
export default function ThemeRadioGroup({ label, heading = false, className = '' }) {
  const t = useT();
  const groupLabel = label ?? t('layout.theme.modeLabel');
  const { mode, setMode } = useTheme();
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
        {THEME_MODES.map((m) => {
          const Icon = MODE_ICONS[m];
          return (
            <label key={m} className="theme-opt">
              <input type="radio" name={name} value={m} checked={mode === m} onChange={() => setMode(m)} className="theme-opt__input" />
              <span className="theme-opt__body">
                <Icon aria-hidden="true" className="theme-opt__icon" />
                <span className="theme-opt__text">{t(`layout.theme.mode.${m}`)}</span>
                {mode === m && <FiCheck aria-hidden="true" className="theme-opt__check" />}
              </span>
            </label>
          );
        })}
      </div>
    </>
  );
}
