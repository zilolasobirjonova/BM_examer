import { useCallback, useId, useRef, useState } from 'react';
import { FiCheck } from 'react-icons/fi';
import useDismissable from '../../hooks/useDismissable';
import { LANGS, LANG_NAMES, useI18n } from '../../i18n';
import Flag from './Flag';
import './Navbar.css';
import './ThemeToggle.css';

function LanguageRadios({ onPick, className = '', ariaLabel }) {
  const { lang, setLanguage } = useI18n();
  const name = useId();
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={`theme-opts ${className}`.trim()}>
      {LANGS.map((code) => (
        <label key={code} className="theme-opt">
          <input
            type="radio"
            name={name}
            value={code}
            checked={lang === code}
            onChange={() => {
              setLanguage(code);
              onPick?.();
            }}
            className="theme-opt__input"
            lang={code}
          />
          <span className="theme-opt__body">
            <Flag lang={code} />
            <span className="theme-opt__text" lang={code}>
              {LANG_NAMES[code]}
            </span>
            {lang === code && <FiCheck aria-hidden="true" className="theme-opt__check" />}
          </span>
        </label>
      ))}
    </div>
  );
}

/**
 * Interfeys tili tanlagichi (O'zbekcha / Русский / English — har tilning O'Z nomi bilan).
 *  - `variant="menu"` (standart; Navbar, ommaviy sarlavha, Login/Register): ixcham disclosure (joriy til bayrog'i + "UZ"), ochilganda panel ichida
 *    native radiogroup. Mobilda faqat bayroq + kod: joy tejaladi.
 *  - `variant="radios"` (Profil "Ko'rinish" kartasi): to'g'ridan-to'g'ri radiogroup.
 * Almashtirish sahifani qayta yuklamaydi: til paketi yuklangach (dinamik chunk) barcha matnlar bir zumda yangilanadi.
 */
export default function LanguageSwitcher({ variant = 'menu', className = '' }) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismissable({ open, onClose: close, containerRef: wrapRef, triggerRef });

  if (variant === 'radios') return <LanguageRadios ariaLabel={t('layout.language.label')} className={className} />;

  const label = t('layout.language.trigger', { name: LANG_NAMES[lang] });
  return (
    <div className={`theme-toggle lang-switch ${className}`.trim()} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn theme-toggle__trigger lang-switch__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={label}
        title={label}
      >
        <Flag lang={lang} />
        <span className="lang-switch__code" aria-hidden="true">
          {lang.toUpperCase()}
        </span>
      </button>
      {open && (
        <div className="theme-toggle__panel lang-switch__panel" id={panelId}>
          <LanguageRadios
            ariaLabel={t('layout.language.label')}
            onPick={() => {
              setOpen(false);
              triggerRef.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
