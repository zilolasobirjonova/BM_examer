import { FiAlertTriangle, FiCheck, FiLoader } from 'react-icons/fi';
import './Exam.css';

/**
 * Javob saqlash holati: ikonka + matn (rang emas). Element DOIM DOM'da (aria-live polite) — kontent o'zgarsa e'lon qilinadi.
 * status: undefined | 'saving' | 'saved' | 'error'
 */
export default function SaveStatus({ status, error }) {
  let content = null;
  if (status === 'saving') {
    content = (
      <>
        <FiLoader className="save-status__spin" aria-hidden="true" /> Saqlanmoqda…
      </>
    );
  } else if (status === 'saved') {
    content = (
      <>
        <FiCheck aria-hidden="true" /> Saqlandi
      </>
    );
  } else if (status === 'error') {
    content = (
      <>
        <FiAlertTriangle aria-hidden="true" /> {error || 'Saqlanmadi'}
      </>
    );
  }
  return (
    <p className={`save-status ${status ? `save-status--${status}` : ''}`} role="status" aria-live="polite">
      {content}
    </p>
  );
}
