import { FiAward, FiBell, FiCheckCircle, FiXCircle } from 'react-icons/fi';
import { KIND_ANSWERS, KIND_APPROVED, KIND_REJECTED } from '../../utils/notifications';

const KINDS = {
  [KIND_APPROVED]: { Icon: FiCheckCircle, tone: 'success' },
  [KIND_REJECTED]: { Icon: FiXCircle, tone: 'danger' },
  [KIND_ANSWERS]: { Icon: FiAward, tone: 'info' },
};

/** Bildirishnoma turi ikonkasi (dekorativ: ma'no sarlavha matnida). Noma'lum tur — oddiy qo'ng'iroqcha. */
export default function KindIcon({ kind }) {
  const { Icon, tone } = KINDS[kind] || { Icon: FiBell, tone: 'neutral' };
  return (
    <span className={`notif-kind notif-kind--${tone}`} aria-hidden="true">
      <Icon />
    </span>
  );
}
