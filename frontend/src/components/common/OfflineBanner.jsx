import { FiWifi, FiWifiOff } from 'react-icons/fi';
import useOnlineStatus from '../../hooks/useOnlineStatus';
import './OfflineBanner.css';

/**
 * Global oflayn banner (AppLayout va auth sahifalari). `navigator.onLine` faqat TEZKOR signal: u "online" desa ham
 * server javob bermasligi mumkin — haqiqiy API xatolari o'z joyida ko'rsatiladi. Imtihon sahifasida ishlatilMAYDI
 * (u yerda `ConnectionBanner` bor — takrorlama yo'q).
 *
 * Konteyner (`role=status`, aria-live=polite) har doim DOM'da: ekran o'quvchi o'zgarishni e'lon qilishi uchun
 * jonli hudud matn paydo bo'lishidan OLDIN mavjud bo'lishi kerak.
 */
export default function OfflineBanner() {
  const { online, restored } = useOnlineStatus();
  return (
    <div className="net-slot" role="status" aria-live="polite" aria-atomic="true">
      {!online && (
        <div className="net-banner net-banner--offline">
          <FiWifiOff aria-hidden="true" />
          <span>Internet aloqasi yo&apos;q — o&apos;zgarishlar saqlanmasligi mumkin</span>
        </div>
      )}
      {online && restored && (
        <div className="net-banner net-banner--restored">
          <FiWifi aria-hidden="true" />
          <span>Aloqa tiklandi</span>
        </div>
      )}
    </div>
  );
}
