import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { FiX } from 'react-icons/fi';
import useAuth from '../../hooks/useAuth';
import { NAV_ITEMS } from './navItems';
import { prefetchRoute } from '../../utils/prefetchRoute';
import { useT } from '../../i18n';
import './Sidebar.css';

export default function Sidebar({ open, onClose, id }) {
  const { user } = useAuth();
  const t = useT();
  const items = NAV_ITEMS[user?.role] || [];

  // Mobil drawer ochiq bo'lganda Esc yopadi.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      <div className={`sidebar-overlay ${open ? 'is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside id={id} className={`sidebar ${open ? 'is-open' : ''}`} aria-label={t('layout.menu.main')}>
        <button type="button" className="icon-btn sidebar__close" onClick={onClose} aria-label={t('layout.menu.close')}>
          <FiX aria-hidden="true" />
        </button>
        <nav>
          <ul className="sidebar__list">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.labelKey}>
                  {item.to ? (
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      onMouseEnter={() => prefetchRoute(item.to)}
                      onFocus={() => prefetchRoute(item.to)}
                      className={({ isActive }) => `sidebar__link ${isActive ? 'is-active' : ''}`}
                    >
                      <Icon aria-hidden="true" />
                      <span>{t(item.labelKey)}</span>
                    </NavLink>
                  ) : (
                    <span className="sidebar__link is-disabled" aria-disabled="true">
                      <Icon aria-hidden="true" />
                      <span>{t(item.labelKey)}</span>
                      <small className="sidebar__soon">{item.soon}</small>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
