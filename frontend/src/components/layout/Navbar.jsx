import { useCallback, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiLogOut, FiMenu, FiChevronDown, FiUser } from 'react-icons/fi';
import toast from 'react-hot-toast';
import useAuth from '../../hooks/useAuth';
import useDismissable from '../../hooks/useDismissable';
import NotificationBell from '../notifications/NotificationBell';
import Avatar from '../common/Avatar';
import { Spinner } from '../common/Spinner';
import { ROLE_LABELS, roleHome } from '../../utils/roles';
import { prefetchRoute } from '../../utils/prefetchRoute';
import { useT } from '../../i18n';
import LanguageSwitcher from './LanguageSwitcher';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import './Navbar.css';

function displayName(user) {
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return full || user.username;
}

export default function Navbar({ onMenuClick, menuOpen = false, menuControls }) {
  const { user, logout } = useAuth();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const loggingOutRef = useRef(false);
  const panelId = useId();

  // Disclosure naqshi (ARIA menu EMAS): Esc / tashqariga bosish / Tab bilan chiqish yopadi (hooks/useDismissable).
  const close = useCallback(() => setOpen(false), []);
  useDismissable({ open, onClose: close, containerRef: wrapRef, triggerRef });

  const handleLogout = async () => {
    if (loggingOutRef.current) return; // ikki marta bosishdan himoya
    loggingOutRef.current = true;
    setLoggingOut(true);
    try {
      await logout();
      toast.success(t('layout.user.loggedOut'));
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  };

  return (
    <header className="navbar">
      <div className="navbar__left">
        {onMenuClick && (
          <button
            type="button"
            className="icon-btn navbar__burger"
            onClick={onMenuClick}
            aria-label={t('layout.menu.open')}
            aria-expanded={menuOpen}
            aria-controls={menuControls}
          >
            <FiMenu aria-hidden="true" />
          </button>
        )}
        <Logo to={user ? roleHome(user.role) : '/'} />
      </div>

      <div className="navbar__right">
        <LanguageSwitcher />
        <ThemeToggle />
        {user && <NotificationBell />}
        {user && (
          <div className="user-menu" ref={wrapRef}>
            <button
              ref={triggerRef}
              type="button"
              className="user-menu__trigger"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              aria-label={t('layout.user.menu', { name: displayName(user) })}
            >
              <Avatar user={user} />
              <span className="user-menu__name">{displayName(user)}</span>
              <FiChevronDown aria-hidden="true" className="user-menu__chevron" />
            </button>
            {open && (
              <div className="user-menu__panel" id={panelId}>
                <div className="user-menu__info">
                  <strong>{displayName(user)}</strong>
                  <span>@{user.username}</span>
                  <span className="badge">{ROLE_LABELS[user.role] || user.role}</span>
                </div>
                <Link to="/profile" className="user-menu__item" onClick={() => setOpen(false)} onMouseEnter={() => prefetchRoute('/profile')} onFocus={() => prefetchRoute('/profile')}>
                  <FiUser aria-hidden="true" /> {t('layout.user.profile')}
                </Link>
                <button
                  type="button"
                  className={`user-menu__item ${loggingOut ? 'is-loading' : ''}`}
                  onClick={handleLogout}
                  disabled={loggingOut}
                  aria-busy={loggingOut || undefined}
                >
                  {loggingOut ? <Spinner size={16} label={t('layout.user.loggingOut')} /> : <FiLogOut aria-hidden="true" />}
                  <span>{loggingOut ? t('layout.user.loggingOut') : t('layout.user.logout')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
