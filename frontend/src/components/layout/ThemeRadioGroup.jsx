import { useId } from 'react';
import { FiCheck } from 'react-icons/fi';
import useTheme from '../../hooks/useTheme';
import { MODE_LABELS, THEME_MODES } from '../../utils/theme';
import { MODE_ICONS } from './themeIcons';
import './ThemeToggle.css';

/**
 * Uch holatli tanlov (Avto / Yorug' / Qorong'i): native radio'lar (strelka tugmalari va guruh semantikasi brauzerdan).
 * Tanlangan variant rangga emas, belgi (check) va qalin yozuvga ham tayanadi.
 */
export default function ThemeRadioGroup({ label = 'Mavzu', className = '' }) {
  const { mode, setMode } = useTheme();
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={`theme-opts ${className}`.trim()}>
      {THEME_MODES.map((m) => {
        const Icon = MODE_ICONS[m];
        return (
          <label key={m} className="theme-opt">
            <input type="radio" name={name} value={m} checked={mode === m} onChange={() => setMode(m)} className="theme-opt__input" />
            <span className="theme-opt__body">
              <Icon aria-hidden="true" className="theme-opt__icon" />
              <span className="theme-opt__text">{MODE_LABELS[m]}</span>
              {mode === m && <FiCheck aria-hidden="true" className="theme-opt__check" />}
            </span>
          </label>
        );
      })}
    </div>
  );
}
