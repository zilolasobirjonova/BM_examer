import { FiCheck, FiX } from 'react-icons/fi';
import { useT } from '../../i18n';
import './Results.css';

/**
 * Qisqa javob (short_answer) ko'rinishlari. Javoblar oddiy MATN (LaTeX emas): React o'zi escape qiladi.
 * Holat rangga tayanmaydi: belgi (✓/✗) + matn.
 */

/** Qabul qilinadigan (to'g'ri) javoblar ro'yxati — o'qituvchi/admin savol ko'rinishi va natija tahlili. */
export function AcceptedAnswers({ answers, className = '' }) {
  const t = useT();
  const list = Array.isArray(answers) ? answers : [];
  return (
    <div className={`sa-accepted ${className}`}>
      <span className="sa-label">{t('results.review.acceptedAnswers')}</span>
      <ul className="sa-chips" aria-label={t('results.review.acceptedAnswers')}>
        {list.map((a, i) => (
          <li key={`${i}-${a}`} className="sa-chip sa-chip--right">
            <FiCheck aria-hidden="true" /> <bdi>{a}</bdi>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Natija tahlili (o'quvchi va o'qituvchi): o'quvchi yozgan javob + to'g'ri javob(lar).
 * `item.accepted_answers` bo'lmasa (natija rejimi ruxsat bermagan) faqat o'quvchi javobi ko'rsatiladi.
 */
export function ShortAnswerReview({ item }) {
  const t = useT();
  const text = item.text_answer || '';
  const correct = Boolean(item.is_correct);
  return (
    <div className="sa-review" data-testid="short-answer-review">
      <div className="sa-given">
        <span className="sa-label">{t('results.review.yourAnswer')}</span>
        {text ? (
          <span className={`sa-chip ${correct ? 'sa-chip--right' : 'sa-chip--wrong'}`}>
            {correct ? <FiCheck aria-hidden="true" /> : <FiX aria-hidden="true" />} <bdi>{text}</bdi>
          </span>
        ) : (
          <span className="sa-empty">{t('results.review.unanswered')}</span>
        )}
      </div>
      {Array.isArray(item.accepted_answers) && <AcceptedAnswers answers={item.accepted_answers} />}
    </div>
  );
}
