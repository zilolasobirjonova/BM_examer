import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Spinner';
import ErrorState from '../common/ErrorState';
import useAuth from '../../hooks/useAuth';
import { useT } from '../../i18n';

/**
 * Faqat kirgan foydalanuvchilar uchun. Anonim -> /login (qaytish manzili state.from da).
 * Ilova ishga tushishida tarmoq/5xx xatosi bo'lsa (tokenlar saqlangan) — /login emas, "Qayta urinish" holati.
 * Majburiy parol almashtirish (user.must_change_password): `/change-password` dan boshqa har qanday himoyalangan
 * marshrut shu sahifaga yo'naltiriladi (backend ham boshqa endpointlarni 403 bilan bloklaydi).
 */
export const CHANGE_PASSWORD_PATH = '/change-password';

export default function ProtectedRoute() {
  const { user, loading, bootError, retryBoot } = useAuth();
  const t = useT();
  const location = useLocation();

  if (loading) return <Loader fullscreen label={t('common.checkingSession')} />;
  if (!user && bootError) {
    return (
      <main className="boot-error">
        <ErrorState title={t('common.sessionCheckFailed')} message={bootError} onRetry={retryBoot} />
      </main>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (user.must_change_password && location.pathname !== CHANGE_PASSWORD_PATH) return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  return <Outlet />;
}
