import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiLogOut, FiMenu, FiChevronDown, FiUser } from 'react-icons/fi';
import toast from 'react-hot-toast';
import useAuth from '../../hooks/useAuth';
import Avatar from '../common/Avatar';
import { ROLE_LABELS, roleHome } from '../../utils/roles';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import './Navbar.css';

function displayName(user) {
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return full || user.username;
}

export default function Navbar({ onMenuClick, menuOpen = false, menuControls }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    toast.success('Tizimdan chiqdingiz');
  };

  return (
    <header className="navbar">
      <div className="navbar__left">
        {onMenuClick && (
          <button
            type="button"
            className="icon-btn navbar__burger"
            onClick={onMenuClick}
            aria-label="Menyuni ochish"
            aria-expanded={menuOpen}
            aria-controls={menuControls}
          >
            <FiMenu aria-hidden="true" />
          </button>
        )}
        <Logo to={user ? roleHome(user.role) : '/'} />
      </div>

      <div className="navbar__right">
        <ThemeToggle />
        {user && (
          <div className="user-menu" ref={wrapRef}>
            <button
              type="button"
              className="user-menu__trigger"
              onClick={() => setOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-label={`Foydalanuvchi menyusi: ${displayName(user)}`}
            >
              <Avatar user={user} />
              <span className="user-menu__name">{displayName(user)}</span>
              <FiChevronDown aria-hidden="true" className="user-menu__chevron" />
            </button>
            {open && (
              <div className="user-menu__panel" role="menu">
                <div className="user-menu__info">
                  <strong>{displayName(user)}</strong>
                  <span>@{user.username}</span>
                  <span className="badge">{ROLE_LABELS[user.role] || user.role}</span>
                </div>
                <Link to="/profile" role="menuitem" className="user-menu__item" onClick={() => setOpen(false)}>
                  <FiUser aria-hidden="true" /> Profil
                </Link>
                <button type="button" role="menuitem" className="user-menu__item" onClick={handleLogout}>
                  <FiLogOut aria-hidden="true" /> Chiqish
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
