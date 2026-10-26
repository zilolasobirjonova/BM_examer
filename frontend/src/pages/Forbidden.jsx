import { Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { useT } from '../i18n';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { roleHome } from '../utils/roles';
import '../components/common/Button.css';
import './StatusPage.css';

export default function Forbidden() {
  useDocumentTitle('403');
  const { user } = useAuth();
  const t = useT();
  return (
    <section className="status-page">
      <p className="status-page__code">403</p>
      <h1>{t('common.status.forbiddenTitle')}</h1>
      <p className="status-page__text">{t('common.status.forbiddenText')}</p>
      <Link className="btn btn--primary btn--md" to={roleHome(user?.role)}>
        {t('common.status.backHome')}
      </Link>
    </section>
  );
}
