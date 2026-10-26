import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import Loader from '../common/Spinner';
import ErrorState from '../common/ErrorState';
import PublicLayout from '../public/PublicLayout';
import useAuth from '../../hooks/useAuth';
import { useT } from '../../i18n';
import UnknownRole from '../../pages/UnknownRole';
import { isKnownRole, roleHome } from '../../utils/roles';
import { loaders } from '../../utils/routeLoaders';
import { CHANGE_PASSWORD_PATH } from './ProtectedRoute';

const Landing = lazy(loaders.Landing);

/**
 * "/" — ikki xil xatti-harakat:
 *  - kirgan foydalanuvchi -> o'z paneli (avvalgi HomeRedirect mantiqi: majburiy parol almashtirish, noma'lum rol sahifasi);
 *  - kirmagan mehmon -> ommaviy landing (avval /login ga yo'naltirilardi).
 * Ilova ishga tushishida tarmoq/5xx xatosi (tokenlar saqlangan): landing EMAS — "Qayta urinish" holati (ProtectedRoute bilan bir xil),
 * aks holda sessiyasi bor foydalanuvchi serveri o'chiq paytda o'zini "chiqib ketgan" deb o'ylaydi.
 */
export default function RootRoute() {
  const { user, loading, bootError, retryBoot } = useAuth();
  const t = useT();

  if (loading) return <Loader fullscreen label={t('common.checkingSession')} />;
  if (!user && bootError) {
    return (
      <main className="boot-error">
        <ErrorState title={t('common.sessionCheckFailed')} message={bootError} onRetry={retryBoot} />
      </main>
    );
  }
  if (!user) {
    return (
      <PublicLayout>
        <Landing />
      </PublicLayout>
    );
  }
  if (user.must_change_password) return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  if (!isKnownRole(user.role)) {
    return (
      <main>
        <UnknownRole />
      </main>
    );
  }
  return <Navigate to={roleHome(user.role)} replace />;
}
