import Logo from '../../components/layout/Logo';
import ThemeToggle from '../../components/layout/ThemeToggle';
import OfflineBanner from '../../components/common/OfflineBanner';
import Floral from '../../components/common/Floral';
import LanguageSwitcher from '../../components/layout/LanguageSwitcher';
import './Auth.css';

/** Login/Register uchun markazlashgan glass-karta. */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <Floral name="sprig" className="auth-page__floral auth-page__floral--tl" />
      <Floral name="rose" className="auth-page__floral auth-page__floral--br floral--sway" />
      <Floral name="daisy" className="auth-page__floral auth-page__floral--bl floral--sway" />
      <OfflineBanner />
      <div className="auth-page__theme">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <main className="auth-card">
        <div className="auth-card__brand">
          <Logo size="lg" />
        </div>
        <h1 className="auth-card__title">{title}</h1>
        {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
        {children}
        {footer && <div className="auth-card__footer">{footer}</div>}
      </main>
    </div>
  );
}
