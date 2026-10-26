import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Footer from '../layout/Footer';
import Logo from '../layout/Logo';
import ThemeToggle from '../layout/ThemeToggle';
import OfflineBanner from '../common/OfflineBanner';
import { Spinner } from '../common/Spinner';
import useAuth from '../../hooks/useAuth';
import { PUBLIC_LINKS } from '../../utils/publicLinks';
import { roleHome } from '../../utils/roles';
import LanguageSwitcher from '../layout/LanguageSwitcher';
import { useT } from '../../i18n';
import './Public.css';

/**
 * Ommaviy sahifalar (landing, "Biz haqimizda", "Yo'riqnoma", sertifikat tekshiruvi) uchun umumiy qobiq: ixcham sarlavha
 * (logo, mavzu, Kirish / Ro'yxatdan o'tish yoki — kirgan bo'lsa — "Panelga o'tish"), asosiy kontent va Footer.
 * Sidebar yo'q: bu sahifalar tizimga kirmagan mehmon uchun. `children` berilmasa `<Outlet />`.
 */
export default function PublicLayout({ children }) {
  const { user } = useAuth();
  const t = useT();
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const lastPath = useRef(pathname);

  // SPA fokus boshqaruvi (AppLayout bilan bir xil): yo'l almashganda fokus `main` ga ko'chadi, birinchi yuklashda emas.
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    mainRef.current?.focus();
  }, [pathname]);

  return (
    <div className="pub">
      <a href="#main-content" className="skip-link">
        {t('layout.skipLink')}
      </a>
      <OfflineBanner />
      <header className="pub-header">
        <div className="pub-header__bar">
          <Logo to="/" />
          <div className="pub-header__actions">
            <LanguageSwitcher />
            <ThemeToggle />
            {user ? (
              <Link to={roleHome(user.role)} className="btn btn--primary btn--md">
                <span className="btn__label">{t('layout.publicHeader.toPanel')}</span>
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn--secondary btn--md">
                  <span className="btn__label">{t('layout.publicHeader.login')}</span>
                </Link>
                <Link to="/register" className="btn btn--primary btn--md pub-header__register">
                  <span className="btn__label">{t('layout.publicHeader.register')}</span>
                </Link>
              </>
            )}
          </div>
        </div>
        <nav className="pub-nav" aria-label={t('layout.publicHeader.nav')}>
          {PUBLIC_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="pub-nav__link">
              {t(l.labelKey)}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main-content" ref={mainRef} className="pub-main" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="pub-loading">
              <Spinner size={36} label={t('common.loadingPage')} />
            </div>
          }
        >
          {children ?? <Outlet />}
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
