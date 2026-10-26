import { FiAlertTriangle, FiCheck, FiLoader } from 'react-icons/fi';
import { useT } from '../../i18n';
import './Exam.css';

/**
 * Javob saqlash holati: ikonka + matn (rang emas). Element DOIM DOM'da (aria-live polite) — kontent o'zgarsa e'lon qilinadi.
 * status: undefined | 'saving' | 'saved' | 'error'
 */
export default function SaveStatus({ status, error }) {
  const t = useT();
  let content = null;
  if (status === 'saving') {
    content = (
      <>
        <FiLoader className="save-status__spin" aria-hidden="true" /> {t('exam.save.saving')}
      </>
    );
  } else if (status === 'saved') {
    content = (
      <>
        <FiCheck aria-hidden="true" /> {t('exam.save.saved')}
      </>
    );
  } else if (status === 'error') {
    content = (
      <>
        <FiAlertTriangle aria-hidden="true" /> {error || t('exam.save.failed')}
      </>
    );
  }
  return (
    <p className={`save-status ${status ? `save-status--${status}` : ''}`} role="status" aria-live="polite">
      {content}
    </p>
  );
}
