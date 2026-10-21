import { useCallback, useId, useRef, useState } from 'react';
import useDismissable from '../../hooks/useDismissable';
import useTheme from '../../hooks/useTheme';
import { MODE_LABELS } from '../../utils/theme';
import ThemeRadioGroup from './ThemeRadioGroup';
import { MODE_ICONS } from './themeIcons';
import './Navbar.css';
import './ThemeToggle.css';

/**
 * Mavzu almashtirgich (Navbar, Login/Register/ChangePassword): disclosure naqshi — tugma joriy holatni ikonka + matn
 * bilan ko'rsatadi ("Mavzu: Avto"), bosilganda 3 ta radio (Avto / Yorug' / Qorong'i) ochiladi. Esc / tashqariga bosish yopadi.
 */
export default function ThemeToggle() {
  const { mode } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismissable({ open, onClose: close, containerRef: wrapRef, triggerRef });
  const Icon = MODE_ICONS[mode];

  return (
    <div className="theme-toggle" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn theme-toggle__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Mavzu: ${MODE_LABELS[mode]}`}
        title={`Mavzu: ${MODE_LABELS[mode]}`}
      >
        <Icon aria-hidden="true" />
        <span className="theme-toggle__label" aria-hidden="true">
          {MODE_LABELS[mode]}
        </span>
      </button>
      {open && (
        <div className="theme-toggle__panel" id={panelId}>
          <ThemeRadioGroup />
        </div>
      )}
    </div>
  );
}
