import { Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { roleHome } from '../utils/roles';
import '../components/common/Button.css';
import './StatusPage.css';

export default function NotFound() {
  useDocumentTitle('404');
  const { user } = useAuth();
  return (
    <main className="status-page status-page--standalone">
      <p className="status-page__code">404</p>
      <h1>Sahifa topilmadi</h1>
      <p className="status-page__text">Siz izlayotgan sahifa mavjud emas yoki ko&apos;chirilgan.</p>
      <Link className="btn btn--primary btn--md" to={user ? roleHome(user.role) : '/login'}>
        {user ? 'Bosh sahifaga qaytish' : 'Kirish sahifasiga'}
      </Link>
    </main>
  );
}
