import { Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { useT } from '../i18n';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { roleHome } from '../utils/roles';
import '../components/common/Button.css';
import './StatusPage.css';

export default function NotFound() {
  useDocumentTitle('404');
  const { user } = useAuth();
  const t = useT();
  return (
    <main className="status-page status-page--standalone">
      <p className="status-page__code">404</p>
      <h1>{t('common.status.notFoundTitle')}</h1>
      <p className="status-page__text">{t('common.status.notFoundText')}</p>
      <Link className="btn btn--primary btn--md" to={user ? roleHome(user.role) : '/login'}>
        {user ? t('common.status.backHome') : t('common.status.toLogin')}
      </Link>
    </main>
  );
}
