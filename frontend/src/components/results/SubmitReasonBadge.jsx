import { FiAlertTriangle } from 'react-icons/fi';
import { Badge } from '../common';
import { submitReasonInfo } from '../../utils/grades';
import { useT } from '../../i18n';

/**
 * Urinish qanday yakunlangani (TestAttempt.submit_reason): "Qo'lda" / "Vaqt tugadi" / "Oynadan chiqdi (avto)" / "Test yakunlandi".
 * '' yoki yo'q (eski urinishlar) -> hech narsa. Noma'lum qiymat -> "Test yakunlandi". Ma'no matn bilan (rang faqat qo'shimcha);
 * "Oynadan chiqdi" ogohlantiruvchi: sariq + ikonka.
 */
export default function SubmitReasonBadge({ reason, prefix = false }) {
  const t = useT();
  const info = submitReasonInfo(reason);
  if (!info) return null;
  return (
    <Badge variant={info.variant}>
      {info.warn && <FiAlertTriangle aria-hidden="true" />}
      {prefix ? t('results.submitReason.prefix', { label: info.label }) : info.label}
    </Badge>
  );
}
