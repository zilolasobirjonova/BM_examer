import { Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { roleHome } from '../utils/roles';
import '../components/common/Button.css';
import './StatusPage.css';

export default function Forbidden() {
  useDocumentTitle('403');
  const { user } = useAuth();
  return (
    <section className="status-page">
      <p className="status-page__code">403</p>
      <h1>Ruxsat yo&apos;q</h1>
      <p className="status-page__text">Bu sahifaga kirish uchun sizning rolingizda ruxsat mavjud emas.</p>
      <Link className="btn btn--primary btn--md" to={roleHome(user?.role)}>
        Bosh sahifaga qaytish
      </Link>
    </section>
  );
}
