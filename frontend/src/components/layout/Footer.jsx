import { Link } from 'react-router-dom';
import { APP_NAME } from '../../utils/brand';
import { PUBLIC_LINKS } from '../../utils/publicLinks';
import './Footer.css';
import '../common/Floral.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="floral-line footer__floral" aria-hidden="true" />
      <span>© {new Date().getFullYear()} {APP_NAME}</span>
      <ul className="footer__links" aria-label="Foydali havolalar">
        {PUBLIC_LINKS.map((l) => (
          <li key={l.to}>
            <Link to={l.to}>{l.label}</Link>
          </li>
        ))}
      </ul>
      <span className="footer__muted">Onlayn test platformasi</span>
    </footer>
  );
}
