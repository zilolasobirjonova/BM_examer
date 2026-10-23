import { FiAward, FiBell, FiCheckCircle, FiClipboard, FiUserPlus, FiUsers, FiXCircle } from 'react-icons/fi';
import {
  KIND_ANSWERS,
  KIND_APPROVED,
  KIND_ASSIGNED,
  KIND_CLASS_ADDED,
  KIND_REJECTED,
  KIND_REQUEST_NEW,
} from '../../utils/notifications';

const KINDS = {
  [KIND_REQUEST_NEW]: { Icon: FiUserPlus, tone: 'info' },
  [KIND_APPROVED]: { Icon: FiCheckCircle, tone: 'success' },
  [KIND_REJECTED]: { Icon: FiXCircle, tone: 'danger' },
  [KIND_ANSWERS]: { Icon: FiAward, tone: 'info' },
  [KIND_ASSIGNED]: { Icon: FiClipboard, tone: 'info' },
  [KIND_CLASS_ADDED]: { Icon: FiUsers, tone: 'success' },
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
