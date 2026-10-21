import { Link } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import Floral from './Floral';
import './PageHeader.css';

/**
 * Sahifa sarlavhasi: <h1> + izoh + (ixtiyoriy) amallar va "orqaga" havolasi.
 * back = { to, label }
 */
export default function PageHeader({ title, description, actions = null, back = null }) {
  return (
    <header className="page-header">
      <Floral name="daisy" className="page-header__floral" />
      <div className="page-header__text">
        {back && (
          <Link to={back.to} className="page-header__back">
            <FiArrowLeft aria-hidden="true" /> {back.label}
          </Link>
        )}
        <h1 className="page-header__title">{title}</h1>
        {description && <p className="page-header__desc">{description}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
