import { APP_NAME } from '../../utils/brand';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <span>© {new Date().getFullYear()} {APP_NAME}</span>
      <span className="footer__muted">Onlayn test platformasi</span>
    </footer>
  );
}
