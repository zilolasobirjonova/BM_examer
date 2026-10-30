import { memo, useMemo, useState } from 'react';
import { FiCheck, FiInfo, FiX } from 'react-icons/fi';
import { Badge, Switch } from '../common';
import MathRenderer from '../common/MathRenderer';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { scoreLabel } from '../../utils/formatScore';
import { useT } from '../../i18n';
import { ResultBadge } from './ResultBadge';
import { ShortAnswerReview } from './ShortAnswer';
import './Results.css';

/** Variant qatori (detailed daraja): har holat belgi + MATN bilan (rangga tayanmaydi). */
function ChoiceRow({ choice }) {
  const t = useT();
  const { is_correct: correct, selected } = choice;
  const classes = ['rv-choice', correct && 'is-correct', selected && 'is-selected', selected && !correct && 'is-wrong'].filter(Boolean).join(' ');
  return (
    <li className={classes}>
      <span className="rv-choice__mark" aria-hidden="true">
        {correct ? <FiCheck /> : selected ? <FiX /> : null}
      </span>
      <MathRenderer className="rv-choice__text" text={choice.text} />
      <span className="rv-choice__tags">
        {selected && <span className={`rv-tag ${correct ? 'rv-tag--right' : 'rv-tag--wrong'}`}>{t(correct ? 'results.review.youChose' : 'results.review.youChoseWrong')}</span>}
        {correct && <span className="rv-tag rv-tag--right">{t('results.review.correctAnswer')}</span>}
      </span>
    </li>
  );
}

/** correct_answers darajasi: variantlar ro'yxati yo'q — faqat to'g'ri variantlar matni va tanlanganlar soni. */
function CorrectOnly({ item }) {
  const t = useT();
  const correct = item.correct_choices || [];
  const selected = new Set(item.selected_choices || []);
  const correctIds = new Set(correct.map((c) => c.id));
  const wrongPicked = [...selected].filter((id) => !correctIds.has(id)).length;
  return (
    <>
      <p className="rv-sub">{t('results.review.correctHeading', { count: correct.length })}</p>
      <ul className="rv-choices">
        {correct.map((c) => (
          <li key={c.id} className={`rv-choice is-correct ${selected.has(c.id) ? 'is-selected' : ''}`}>
            <span className="rv-choice__mark" aria-hidden="true">
              <FiCheck />
            </span>
            <MathRenderer className="rv-choice__text" text={c.text} />
            <span className="rv-choice__tags">
              {selected.has(c.id) && <span className="rv-tag rv-tag--right">{t('results.review.youChose')}</span>}
              <span className="rv-tag rv-tag--right">{t('results.review.correctAnswer')}</span>
            </span>
          </li>
        ))}
      </ul>
      {selected.size === 0 ? (
        <p className="rv-note">{t('results.review.unanswered')}</p>
      ) : wrongPicked > 0 ? (
        <p className="rv-note rv-note--wrong">
          <FiX aria-hidden="true" /> {t('results.review.wrongPicked', { count: wrongPicked })}
        </p>
      ) : null}
    </>
  );
}

const ReviewQuestion = memo(function ReviewQuestion({ item, number }) {
  const t = useT();
  const answered = (item.selected_choices || []).length > 0;
  const detailed = Array.isArray(item.choices);
  const shortAnswer = item.question_type === 'short_answer';
  return (
    <li className={`rv-card card ${item.is_correct ? 'is-right' : 'is-wrong'}`} data-testid="review-question">
      <div className="rv-meta">
        <span className="rv-number">{t('results.review.questionNo', { n: number })}</span>
        <Badge variant="primary">{label(QUESTION_TYPE_LABELS, item.question_type)}</Badge>
        <ResultBadge correct={item.is_correct} />
        <span className="rv-earned">
          {scoreLabel(item.points_earned, item.points)}
        </span>
      </div>
      <MathRenderer as="div" className="rv-text" text={item.text} />
      {item.image && <img className="rv-image" src={item.image} alt={t('results.review.imageAlt')} loading="lazy" decoding="async" />}
      {shortAnswer ? (
        <ShortAnswerReview item={item} />
      ) : detailed ? (
        <>
          <ul className="rv-choices">
            {item.choices.map((c) => (
              <ChoiceRow key={c.id} choice={c} />
            ))}
          </ul>
          {!answered && <p className="rv-note">{t('results.review.unanswered')}</p>}
        </>
      ) : (
        <CorrectOnly item={item} />
      )}
    </li>
  );
});

/**
 * Savollar tahlili (correct_answers / detailed). "Faqat xatolar" filtri (aria-live bilan e'lon qilinadi).
 * `questions` — GET /results/attempt/{id}/ ning `questions` massivi.
 */
export default function AnswerReview({ questions, level }) {
  const t = useT();
  const [onlyWrong, setOnlyWrong] = useState(false);
  const wrongCount = useMemo(() => questions.filter((q) => !q.is_correct).length, [questions]);
  const visible = useMemo(() => {
    const numbered = questions.map((q, i) => ({ q, n: i + 1 }));
    return onlyWrong ? numbered.filter((x) => !x.q.is_correct) : numbered;
  }, [questions, onlyWrong]);

  return (
    <section aria-labelledby="review-title" className="rv-section">
      <div className="rv-head">
        <h2 id="review-title" className="admin-section__title">
          {t('results.review.title')}
        </h2>
        <Switch label={t('results.review.onlyWrong', { count: wrongCount })} checked={onlyWrong} onChange={setOnlyWrong} />
      </div>
      {level === 'correct_answers' && (
        <p className="rv-level-note">
          <FiInfo aria-hidden="true" /> {t('results.review.levelNote')}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {onlyWrong ? t('results.review.showingWrong', { count: visible.length }) : t('results.review.showing', { count: visible.length })}
      </p>
      {visible.length === 0 ? (
        <div className="card">
          <p className="rv-note" role="note">
            {questions.length === 0 ? t('results.review.noQuestions') : t('results.review.noWrong')}
          </p>
        </div>
      ) : (
        <ol className="rv-list">
          {visible.map(({ q, n }) => (
            <ReviewQuestion key={q.question_id} item={q} number={n} />
          ))}
        </ol>
      )}
    </section>
  );
}
