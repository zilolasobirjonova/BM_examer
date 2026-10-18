import { Navigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import UnknownRole from '../../pages/UnknownRole';
import { isKnownRole, roleHome } from '../../utils/roles';

/** "/" -> rolga mos bosh sahifa (ProtectedRoute ichida, ya'ni user mavjud). Noma'lum rol -> tushuntirish sahifasi (sikl yo'q). */
export default function HomeRedirect() {
  const { user } = useAuth();
  if (!isKnownRole(user?.role)) return <UnknownRole />;
  return <Navigate to={roleHome(user.role)} replace />;
}
