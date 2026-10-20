import { FiUsers } from 'react-icons/fi';
import { Badge } from '../common';

/** O'quvchi uchun "Sinf testi" belgisi (rang + ikonka + matn): test sinfiga tayinlangan (`is_class_test`). */
export default function ClassTestBadge() {
  return (
    <Badge variant="primary">
      <FiUsers aria-hidden="true" /> Sinf testi
    </Badge>
  );
}
