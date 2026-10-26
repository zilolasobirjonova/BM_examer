import { useCallback, useId, useRef, useState } from 'react';
import useDismissable from '../../hooks/useDismissable';
import useTheme from '../../hooks/useTheme';
import { useT } from '../../i18n';
import SchemeRadioGroup from './SchemeRadioGroup';
import ThemeRadioGroup from './ThemeRadioGroup';
import { MODE_ICONS } from './themeIcons';
import './Navbar.css';
import './ThemeToggle.css';

/**
 * Ko'rinish almashtirgich (Navbar, Login/Register/ChangePassword): disclosure naqshi — tugma joriy holatni ikonka + matn +
 * sxema chipi bilan ko'rsatadi ("Mavzu: Avto, Ko'k-oltin"), bosilganda panel ochiladi: 1-bo'lim "Rejim" (Avto / Yorug' / Qorong'i),
 * 2-bo'lim "Rang sxemasi" (Ko'k-oltin / Zumrad / Pushti gul). Esc / tashqariga bosish yopadi.
 */
export default function ThemeToggle() {
  const { mode, scheme } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismissable({ open, onClose: close, containerRef: wrapRef, triggerRef });
  const Icon = MODE_ICONS[mode];
  const modeName = t(`layout.theme.mode.${mode}`);
  const name = t('layout.theme.toggle', { mode: modeName, scheme: t(`layout.theme.scheme.${scheme}`) });

  return (
    <div className="theme-toggle" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn theme-toggle__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={name}
        title={name}
      >
        <Icon aria-hidden="true" />
        <span className="scheme-swatch scheme-swatch--sm" data-scheme={scheme} aria-hidden="true" />
        <span className="theme-toggle__label" aria-hidden="true">
          {modeName}
        </span>
      </button>
      {open && (
        <div className="theme-toggle__panel" id={panelId}>
          <ThemeRadioGroup heading />
          <SchemeRadioGroup heading />
        </div>
      )}
    </div>
  );
}
