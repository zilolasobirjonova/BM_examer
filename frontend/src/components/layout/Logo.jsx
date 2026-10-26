import { Link } from 'react-router-dom';
import { APP_NAME, LOGO_SRC } from '../../utils/brand';
import Floral from '../common/Floral';
import { useT } from '../../i18n';
import './Navbar.css';

/** Brend logotipi (public/logo.svg) + sayt nomi (VITE_APP_NAME). Nom matn sifatida turadi — rasm dekorativ. */
export default function Logo({ to = '/', size = 'md' }) {
  const t = useT();
  return (
    <Link to={to} className={`logo logo--${size}`} aria-label={t('layout.logoAria', { app: APP_NAME })}>
      <img className="logo__mark" src={LOGO_SRC} alt="" width="36" height="36" decoding="async" aria-hidden="true" />
      <span className="logo__text">{APP_NAME}</span>
      <Floral name="rose" className="logo__floral" />
    </Link>
  );
}
