import useTheme from '../../hooks/useTheme';
import { useT } from '../../i18n';
import { MODE_ICONS } from './themeIcons';
import './Navbar.css';
import './ThemeToggle.css';

const { light: SunIcon, dark: MoonIcon } = MODE_ICONS;

/**
 * Tema tugmasi (Navbar, Login/Register/ChangePassword, public header): faqat ikonka, bosilganda darhol Yorug' <-> Qorong'i.
 * Ikonka JORIY temani ko'rsatadi (qorong'i = oy, yorug' = quyosh); aria-label — bosilsa nima bo'lishi ("Yorug' rejimga o'tish").
 * aria-pressed qo'yilmagan: label amalni aytadi va holat bilan o'zgaradi; ikkalasi birga ekran o'qigichni chalg'itadi. Enter/Space — native.
 */
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const t = useT();
  const name = t(`layout.theme.switchTo.${theme === 'dark' ? 'light' : 'dark'}`);
  return (
    <button type="button" className="icon-btn theme-switch" onClick={toggle} aria-label={name} title={name}>
      <span className="theme-toggle__icons" data-theme-icon={theme} aria-hidden="true">
        <SunIcon className="theme-toggle__icon theme-toggle__icon--sun" />
        <MoonIcon className="theme-toggle__icon theme-toggle__icon--moon" />
      </span>
    </button>
  );
}
