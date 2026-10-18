import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Spinner';
import ErrorState from '../common/ErrorState';
import useAuth from '../../hooks/useAuth';

/**
 * Faqat kirgan foydalanuvchilar uchun. Anonim -> /login (qaytish manzili state.from da).
 * Ilova ishga tushishida tarmoq/5xx xatosi bo'lsa (tokenlar saqlangan) — /login emas, "Qayta urinish" holati.
 */
export default function ProtectedRoute() {
  const { user, loading, bootError, retryBoot } = useAuth();
  const location = useLocation();

  if (loading) return <Loader fullscreen label="Sessiya tekshirilmoqda…" />;
  if (!user && bootError) {
    return (
      <main className="boot-error">
        <ErrorState title="Sessiyani tekshirib bo'lmadi" message={bootError} onRetry={retryBoot} />
      </main>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}
