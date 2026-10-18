import { Link } from 'react-router-dom';
import { FiLock, FiRepeat } from 'react-icons/fi';
import { lockInfo } from '../../utils/studentResults';
import { revealConditionText } from '../../utils/studentTests';
import './Results.css';

/**
 * To'g'ri javoblar qulflangan: sababi va (ma'lum bo'lsa) necha urinish qolgani.
 * Hech qanday javob matni olmaydi — faqat meta-ma'lumot. `test` (GET /tests/{id}/) yo'q bo'lsa taxmin qilinmaydi.
 */
export default function AnswersLockedNotice({ revealCondition, test, testId }) {
  const info = lockInfo(test);
  return (
    <section className="locked-notice card" aria-labelledby="locked-title" data-testid="answers-locked">
      <h2 id="locked-title" className="locked-notice__title">
        <FiLock aria-hidden="true" /> To&apos;g&apos;ri javoblar hozircha yopiq
      </h2>
      {!(info.known && info.unlimited) && <p className="locked-notice__text">{revealConditionText(revealCondition)}</p>}
      {info.known && !info.unlimited && (
        <p className="locked-notice__text">
          Urinishlar: <strong>{info.used}</strong> / {info.max} ishlatilgan
          {info.remaining > 0 ? (
            <>
              , yana <strong>{info.remaining}</strong> ta urinishdan keyin javoblar ochiladi.
            </>
          ) : (
            '.'
          )}
        </p>
      )}
      {info.known && info.unlimited && (
        <p className="locked-notice__text">Bu testda urinishlar soni cheksiz, shuning uchun javoblar faqat o&apos;qituvchi testni yakunlagach ochiladi.</p>
      )}
      {testId && (!info.known || !info.exhausted) && (
        <Link to={`/student/tests/${testId}`} className="btn btn--secondary btn--md">
          <FiRepeat aria-hidden="true" />
          <span className="btn__label">Qayta urinish{info.known && info.remaining != null ? ` (qolgan: ${info.remaining})` : ''}</span>
        </Link>
      )}
    </section>
  );
}
