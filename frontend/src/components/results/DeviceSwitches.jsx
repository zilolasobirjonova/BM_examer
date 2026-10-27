import { FiMonitor } from 'react-icons/fi';
import { Badge } from '../common';
import { useT } from '../../i18n';
import { deviceSignalNote } from '../../utils/deviceSignal';

/** Staff natijalarida urinish boshqa qurilmaga necha marta ko'chirilgani (0 — oddiy matn; >0 — ogohlantiruvchi belgi + matn). */
export default function DeviceSwitches({ value }) {
  const t = useT();
  const n = Number(value) || 0;
  if (n <= 0) return '0';
  return (
    <Badge variant="warning">
      <span title={deviceSignalNote()}>
        <FiMonitor aria-hidden="true" /> {t('teacher.device.times', { count: n })}
      </span>
    </Badge>
  );
}
