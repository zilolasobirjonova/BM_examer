import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Spinner';
import useAuth from '../../hooks/useAuth';

/** Faqat kirgan foydalanuvchilar uchun. Anonim -> /login (qaytish manzili state.from da). */
export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loader fullscreen label="Sessiya tekshirilmoqda…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}
