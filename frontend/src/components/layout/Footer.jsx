import { APP_NAME } from '../../utils/brand';
import './Footer.css';
import '../common/Floral.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="floral-line footer__floral" aria-hidden="true" />
      <span>© {new Date().getFullYear()} {APP_NAME}</span>
      <span className="footer__muted">Onlayn test platformasi</span>
    </footer>
  );
}
