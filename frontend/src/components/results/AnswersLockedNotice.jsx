import { Link } from 'react-router-dom';
import { FiLock, FiRepeat } from 'react-icons/fi';
import { lockInfo } from '../../utils/studentResults';
import { revealConditionText } from '../../utils/studentTests';
import { useI18n } from '../../i18n';
import './Results.css';

/**
 * To'g'ri javoblar qulflangan: sababi va (ma'lum bo'lsa) necha urinish qolgani.
 * Hech qanday javob matni olmaydi — faqat meta-ma'lumot. `test` (GET /tests/{id}/) yo'q bo'lsa taxmin qilinmaydi.
 */
export default function AnswersLockedNotice({ revealCondition, test, testId }) {
  const { t, tx } = useI18n();
  const info = lockInfo(test);
  return (
    <section className="locked-notice card" aria-labelledby="locked-title" data-testid="answers-locked">
      <h2 id="locked-title" className="locked-notice__title">
        <FiLock aria-hidden="true" /> {t('results.locked.title')}
      </h2>
      {!(info.known && info.unlimited) && <p className="locked-notice__text">{revealConditionText(revealCondition)}</p>}
      {info.known && !info.unlimited && (
        <p className="locked-notice__text">
          {info.remaining > 0
            ? tx('results.locked.attemptsRemaining', { used: <strong>{info.used}</strong>, max: info.max, remaining: <strong>{info.remaining}</strong>, count: info.remaining })
            : tx('results.locked.attemptsUsed', { used: <strong>{info.used}</strong>, max: info.max })}
        </p>
      )}
      {info.known && info.unlimited && (
        <p className="locked-notice__text">{t('results.locked.unlimited')}</p>
      )}
      {testId && (!info.known || !info.exhausted) && (
        <Link to={`/student/tests/${testId}`} className="btn btn--secondary btn--md">
          <FiRepeat aria-hidden="true" />
          <span className="btn__label">{t('results.retry')}{info.known && info.remaining != null ? ` ${t('results.retryRemaining', { count: info.remaining })}` : ''}</span>
        </Link>
      )}
    </section>
  );
}
