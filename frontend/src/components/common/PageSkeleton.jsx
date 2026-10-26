import Skeleton from './Skeleton';
import './PageSkeleton.css';
import { useT } from '../../i18n';

/** Sarlavha bloki (PageHeader o'lchamiga mos: h1 ~ 2rem + tavsif). */
function HeaderBlock() {
  return (
    <div className="pskel__header">
      <Skeleton width="min(320px, 70%)" height={32} radius="8px" />
      <Skeleton width="min(480px, 90%)" height={16} style={{ marginTop: 10 }} />
    </div>
  );
}

function Cards({ count = 4 }) {
  return (
    <div className="pskel__kpis">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="pskel__card pskel__card--stat">
          <Skeleton width={44} height={44} radius="12px" />
          <div className="pskel__grow">
            <Skeleton width="60%" height={12} />
            <Skeleton width={64} height={26} style={{ marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ChartCards({ count = 2 }) {
  return (
    <div className="pskel__charts">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="pskel__card">
          <Skeleton width={160} height={18} />
          <Skeleton height={190} radius="12px" style={{ marginTop: 16 }} />
        </div>
      ))}
    </div>
  );
}

function Rows({ count = 6 }) {
  return (
    <div className="pskel__card pskel__table">
      <Skeleton height={14} width="40%" />
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={40} radius="8px" />
      ))}
    </div>
  );
}

const VARIANTS = {
  // Bosh sahifalar: KPI kartalar + grafiklar + oxirgi yozuvlar
  dashboard: () => (
    <>
      <Cards count={4} />
      <ChartCards />
      <Rows count={4} />
    </>
  ),
  // Ro'yxat/jadval sahifalari: asboblar paneli + jadval
  table: () => (
    <>
      <div className="pskel__toolbar">
        <Skeleton width="min(320px, 100%)" height={42} radius="12px" />
        <Skeleton width={180} height={42} radius="12px" />
      </div>
      <Rows count={8} />
    </>
  ),
  // Test kartalari ro'yxati (o'quvchi testlari)
  cards: () => (
    <div className="pskel__cardgrid">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="pskel__card pskel__stack">
          <Skeleton width="70%" height={20} />
          <Skeleton width="40%" height={14} />
          <Skeleton height={44} radius="12px" />
        </div>
      ))}
    </div>
  ),
  // Forma sahifalari (yangi test, profil)
  form: () => (
    <div className="pskel__card pskel__stack">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i}>
          <Skeleton width={120} height={14} />
          <Skeleton height={44} radius="12px" style={{ marginTop: 8 }} />
        </div>
      ))}
      <Skeleton width={140} height={44} radius="12px" />
    </div>
  ),
  // Tafsilot sahifalari: ma'lumot kartasi + tablar + kontent
  detail: () => (
    <>
      <div className="pskel__card pskel__stack">
        <Skeleton width="45%" height={18} />
        <Skeleton height={14} />
        <Skeleton width="80%" height={14} />
      </div>
      <div className="pskel__tabs">
        <Skeleton width={110} height={38} radius="10px" />
        <Skeleton width={110} height={38} radius="10px" />
      </div>
      <Rows count={4} />
    </>
  ),
};

/**
 * Marshrut yuklanayotganda (lazy Suspense fallback) AppLayout `main` ichida ko'rsatiladigan sahifa skeleton'i:
 * Navbar/Sidebar joyida qoladi, kontent yakuniy ko'rinishga yaqin o'lchamda — layout sakramaydi (CLS).
 * `role="status"` + sr-only matn; animatsiya `prefers-reduced-motion` da o'chadi (Skeleton.css).
 */
export default function PageSkeleton({ variant = 'dashboard', label, header = true }) {
  const t = useT();
  const Body = VARIANTS[variant] || VARIANTS.dashboard;
  return (
    <div className="pskel" role="status" aria-busy="true" data-variant={variant}>
      <span className="sr-only">{label ?? t('common.loadingPage')}</span>
      {header && <HeaderBlock />}
      <div className="pskel__body" aria-hidden="true">
        <Body />
      </div>
    </div>
  );
}

/** Imtihon sahifasi (AppLayout'siz, to'liq ekran) uchun yengil fallback: sarlavha paneli + savol kartasi. */
export function ExamSkeleton({ label }) {
  const t = useT();
  return (
    <main className="pskel pskel--exam" id="take-main">
      <h1 className="sr-only">{t('common.test')}</h1>
      <div role="status" aria-busy="true" data-variant="exam">
        <span className="sr-only">{label ?? t('common.loadingTest')}</span>
        <div className="pskel__body" aria-hidden="true">
          <div className="pskel__examhead">
            <Skeleton width={180} height={20} />
            <Skeleton width={90} height={32} radius="10px" />
          </div>
          <div className="pskel__card pskel__stack">
            <Skeleton width="30%" height={16} />
            <Skeleton height={22} />
            <Skeleton width="85%" height={22} />
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} height={52} radius="12px" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
