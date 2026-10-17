import { Link } from 'react-router-dom';
import './Navbar.css';

export default function Logo({ to = '/', size = 'md' }) {
  return (
    <Link to={to} className={`logo logo--${size}`} aria-label="BM Examer — bosh sahifa">
      <span className="logo__mark" aria-hidden="true">
        BM
      </span>
      <span className="logo__text">Examer</span>
    </Link>
  );
}
