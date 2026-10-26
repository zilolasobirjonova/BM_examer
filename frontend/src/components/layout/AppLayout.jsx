import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import PageSkeleton from '../common/PageSkeleton';
import { skeletonVariantFor } from '../../utils/routeSkeleton';
import ErrorBoundary from '../common/ErrorBoundary';
import OfflineBanner from '../common/OfflineBanner';
import useAuth from '../../hooks/useAuth';
import { prefetchRouteIdle } from '../../utils/prefetchRoute';
import { roleHome } from '../../utils/roles';
import { useT } from '../../i18n';
import './AppLayout.css';

const SIDEBAR_ID = 'app-sidebar';

export default function AppLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const t = useT();
  const role = user?.role;
  // Menyu qaysi sahifada ochilganini saqlaymiz: sahifa almashsa avtomatik "yopiq" hisoblanadi.
  const [openedAt, setOpenedAt] = useState(null);
  const sidebarOpen = openedAt === pathname;
  const closeSidebar = useCallback(() => setOpenedAt(null), []);
  const mainRef = useRef(null);
  const lastPath = useRef(pathname);

  // SPA fokus boshqaruvi: marshrut almashganda fokus `main` ga ko'chadi (ekran o'quvchi va klaviatura
  // foydalanuvchisi yangi sahifa boshiga tushadi). Birinchi yuklashda emas; faqat yo'l o'zgarganda
  // (query/hash o'zgarishi, masalan filtr, fokusni o'g'irlamaydi).
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    mainRef.current?.focus();
  }, [pathname]);

  // Kirgandan keyin (bo'sh vaqtda) rolning bosh sahifasi chunk'i oldindan yuklanadi: "Bosh sahifa" ga o'tish tez bo'ladi.
  useEffect(() => (role ? prefetchRouteIdle(roleHome(role)) : undefined), [role]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t('layout.skipLink')}
      </a>
      <Navbar onMenuClick={() => setOpenedAt(sidebarOpen ? null : pathname)} menuOpen={sidebarOpen} menuControls={SIDEBAR_ID} />
      <Sidebar id={SIDEBAR_ID} open={sidebarOpen} onClose={closeSidebar} />
      <div className="app-main">
        {/* Navbar tagida yopishqoq: Sidebar (fixed) va Navbar joyini siljitmaydi */}
        <OfflineBanner />
        <main id="main-content" ref={mainRef} className="app-content" tabIndex={-1}>
          <div className="page-transition" key={pathname}>
            {/* Sahifa yiqilsa Navbar/Sidebar qoladi; marshrut o'zgarsa chegara tiklanadi. */}
            <ErrorBoundary variant="page" resetKeys={[pathname]}>
              <Suspense fallback={<PageSkeleton variant={skeletonVariantFor(pathname)} />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
}
