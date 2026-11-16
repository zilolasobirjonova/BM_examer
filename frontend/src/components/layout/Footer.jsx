import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { APP_NAME } from '../../utils/brand';
import { LEGAL_LINKS, PUBLIC_LINKS } from '../../utils/publicLinks';
import './Footer.css';

export default function Footer() {
  const t = useT();
  return (
    <footer className="footer">
      <div className="footer__line" aria-hidden="true" />
      <span>© {new Date().getFullYear()} {APP_NAME}</span>
      <ul className="footer__links" aria-label={t('layout.footer.links')}>
        {[...PUBLIC_LINKS, ...LEGAL_LINKS].map((l) => (
          <li key={l.to}>
            <Link to={l.to}>{t(l.labelKey)}</Link>
          </li>
        ))}
      </ul>
      <span className="footer__muted">{t('layout.footer.tagline')}</span>
    </footer>
  );
}
