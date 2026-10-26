import { FiUsers } from 'react-icons/fi';
import { Badge } from '../common';
import { useT } from '../../i18n';

/** O'quvchi uchun "Sinf testi" belgisi (rang + ikonka + matn): test sinfiga tayinlangan (`is_class_test`). */
export default function ClassTestBadge() {
  const t = useT();
  return (
    <Badge variant="primary">
      <FiUsers aria-hidden="true" /> {t('student.classes.testBadge')}
    </Badge>
  );
}
