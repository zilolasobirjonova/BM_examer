import { FiHash, FiUsers } from 'react-icons/fi';
import { Badge } from '../common';
import { ACCESS_CLASSES, ACCESS_LABELS, classNamesText } from '../../utils/classes';
import { useT } from '../../i18n';

/** Test kirish usuli belgisi: "Kod bilan" yoki "Sinflar: 9-A, 9-B" (ikonka + matn; rangga tayanmaydi). */
export default function AccessBadge({ test, showNames = true }) {
  const t = useT();
  if (test?.access === ACCESS_CLASSES) {
    const names = showNames ? classNamesText(test) : '';
    return (
      <Badge variant="primary" className="access-badge">
        <FiUsers aria-hidden="true" /> {names ? t('classes.accessBadge.withNames', { names }) : ACCESS_LABELS.classes}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" className="access-badge">
      <FiHash aria-hidden="true" /> {ACCESS_LABELS.code}
    </Badge>
  );
}
