import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Spinner';
import useAuth from '../../hooks/useAuth';
import { useT } from '../../i18n';
import { ROLE_HOME, isKnownRole, roleHome, safeInternalPath } from '../../utils/roles';

/** /login, /register: kirgan foydalanuvchini o'z paneliga (yoki kelgan manziliga) qaytaradi. */
export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const t = useT();
  const location = useLocation();

  if (loading) return <Loader fullscreen label={t('common.checkingSession')} />;
  if (user) {
    // Noma'lum rol: '/' (HomeRedirect) tushuntirish sahifasini ko'rsatadi — /login <-> /login sikli bo'lmaydi.
    if (!isKnownRole(user.role)) return <Navigate to="/" replace />;
    // Vaqtinchalik parol bilan kirgan foydalanuvchi: avval parolni almashtiradi (from e'tiborsiz).
    if (user.must_change_password) return <Navigate to="/change-password" replace />;
    // Boshqa rolning paneli (masalan, admin chiqib ketib, student kirdi) bo'lsa from e'tiborsiz qoldiriladi.
    const from = safeInternalPath(location.state?.from);
    const foreignPanel = from && Object.entries(ROLE_HOME).some(([r, p]) => r !== user.role && from.startsWith(p));
    const target = from && !foreignPanel ? from : roleHome(user.role);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
