import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Spinner';
import useAuth from '../../hooks/useAuth';
import { ROLE_HOME, roleHome, safeInternalPath } from '../../utils/roles';

/** /login, /register: kirgan foydalanuvchini o'z paneliga (yoki kelgan manziliga) qaytaradi. */
export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loader fullscreen label="Sessiya tekshirilmoqda…" />;
  if (user) {
    // Boshqa rolning paneli (masalan, admin chiqib ketib, student kirdi) bo'lsa from e'tiborsiz qoldiriladi.
    const from = safeInternalPath(location.state?.from);
    const foreignPanel = from && Object.entries(ROLE_HOME).some(([r, p]) => r !== user.role && from.startsWith(p));
    const target = from && !foreignPanel ? from : roleHome(user.role);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
