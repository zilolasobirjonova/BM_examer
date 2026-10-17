import { Navigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { roleHome } from '../../utils/roles';

/** "/" -> rolga mos bosh sahifa (ProtectedRoute ichida, ya'ni user mavjud). */
export default function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={roleHome(user?.role)} replace />;
}
