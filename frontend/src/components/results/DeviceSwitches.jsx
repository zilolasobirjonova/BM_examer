import { FiMonitor } from 'react-icons/fi';
import { Badge } from '../common';

import { DEVICE_SIGNAL_NOTE } from '../../utils/deviceSignal';

/** Staff natijalarida urinish boshqa qurilmaga necha marta ko'chirilgani (0 — oddiy matn; >0 — ogohlantiruvchi belgi + matn). */
export default function DeviceSwitches({ value }) {
  const n = Number(value) || 0;
  if (n <= 0) return '0';
  return (
    <Badge variant="warning">
      <span title={DEVICE_SIGNAL_NOTE}>
        <FiMonitor aria-hidden="true" /> {n} marta
      </span>
    </Badge>
  );
}
