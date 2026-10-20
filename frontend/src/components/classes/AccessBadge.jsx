import { FiHash, FiUsers } from 'react-icons/fi';
import { Badge } from '../common';
import { ACCESS_CLASSES, classNamesText } from '../../utils/classes';

/** Test kirish usuli belgisi: "Kod bilan" yoki "Sinflar: 9-A, 9-B" (ikonka + matn; rangga tayanmaydi). */
export default function AccessBadge({ test, showNames = true }) {
  if (test?.access === ACCESS_CLASSES) {
    const names = showNames ? classNamesText(test) : '';
    return (
      <Badge variant="primary" className="access-badge">
        <FiUsers aria-hidden="true" /> {names ? `Sinflar: ${names}` : 'Sinflar'}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" className="access-badge">
      <FiHash aria-hidden="true" /> Kod bilan
    </Badge>
  );
}
