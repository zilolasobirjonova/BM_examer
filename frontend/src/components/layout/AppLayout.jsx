import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import Loader from '../common/Spinner';
import './AppLayout.css';

const SIDEBAR_ID = 'app-sidebar';

export default function AppLayout() {
  const { pathname } = useLocation();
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

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Asosiy kontentga o&apos;tish
      </a>
      <Navbar onMenuClick={() => setOpenedAt(sidebarOpen ? null : pathname)} menuOpen={sidebarOpen} menuControls={SIDEBAR_ID} />
      <Sidebar id={SIDEBAR_ID} open={sidebarOpen} onClose={closeSidebar} />
      <div className="app-main">
        <main id="main-content" ref={mainRef} className="app-content" tabIndex={-1}>
          <div className="page-transition" key={pathname}>
            <Suspense fallback={<Loader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
}
