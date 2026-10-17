import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <span>© {new Date().getFullYear()} BM Examer</span>
      <span className="footer__muted">Onlayn test platformasi</span>
    </footer>
  );
}
