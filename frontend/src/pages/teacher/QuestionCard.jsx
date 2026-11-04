import { memo } from 'react';
import { FiCheck, FiCopy, FiEdit2, FiTrash2 } from 'react-icons/fi';
import { Badge, Button } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import { AcceptedAnswers } from '../../components/results/ShortAnswer';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { pointsLabel } from '../../utils/formatScore';
import { useT } from '../../i18n';

/**
 * Savol kartasi. To'g'ri variant FAQAT rang bilan emas: belgi (✓) + "To'g'ri javob" matni + rangli ramka.
 * `memo`: 100+ savolli ro'yxatda faqat o'zgargan karta qayta chiziladi (KaTeX qimmat).
 */
function QuestionCard({ question, number, editable, onEdit, onDelete, onDuplicate, duplicating = false, selectable = false, selected = false, onToggle }) {
  const t = useT();
  const q = question;
  const body = (
    <>
      <div className="qcard__meta">
        <span className="qcard__number">{number}.</span>
        <Badge variant="primary">{label(QUESTION_TYPE_LABELS, q.question_type)}</Badge>
        <Badge variant={DIFFICULTY_VARIANTS[q.difficulty]}>{label(DIFFICULTY_LABELS, q.difficulty)}</Badge>
        {q.needs_answer && <Badge variant="warning">{t('questions.card.needsAnswer')}</Badge>}
        <span className="qcard__points">{pointsLabel(q.points)}</span>
      </div>
      <MathRenderer as="div" className="qcard__text" text={q.text} />
      {q.image && <img className="qcard__image" src={q.image} alt={t('questions.card.imageAlt')} loading="lazy" decoding="async" />}
      {q.question_type === 'short_answer' && <AcceptedAnswers answers={q.accepted_answers} />}
      <ul className="qchoices">
        {(q.choices || []).map((c) => (
          <li key={c.id} className={`qchoice ${c.is_correct ? 'is-correct' : ''}`}>
            <span className="qchoice__mark" aria-hidden="true">
              {c.is_correct ? <FiCheck /> : null}
            </span>
            <MathRenderer className="qchoice__text" text={c.text} />
            {c.is_correct && <span className="qchoice__tag">{t('questions.card.correctAnswer')}</span>}
          </li>
        ))}
      </ul>
      {editable && (
        <div className="qcard__actions">
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => onEdit(q)} aria-label={t('questions.card.editAria', { n: number })}>
            {t('questions.card.edit')}
          </Button>
          {onDuplicate && (
            <Button variant="secondary" size="sm" icon={<FiCopy aria-hidden="true" />} onClick={() => onDuplicate(q)} loading={duplicating} aria-label={t('questions.card.copyAria', { n: number })}>
              {t('questions.card.copy')}
            </Button>
          )}
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => onDelete(q)} aria-label={t('questions.card.deleteAria', { n: number })}>
            {t('questions.card.delete')}
          </Button>
        </div>
      )}
    </>
  );
  if (!selectable) {
    return (
      <li className="qcard card" data-testid="question-card" id={`qcard-${q.id}`} tabIndex={-1}>
        {body}
      </li>
    );
  }
  // Bank: tanlash katagi (testga qo'shish uchun). Katak kartaning chap tomonida, matn alohida ustunda.
  return (
    <li className={`qcard qcard--selectable card ${selected ? 'is-selected' : ''}`} data-testid="question-card" id={`qcard-${q.id}`} tabIndex={-1}>
      <div className="qcard__check">
        <input
          type="checkbox"
          className="checkbox__input"
          checked={selected}
          onChange={() => onToggle?.(q.id)}
          aria-label={t('questions.card.selectAria', { n: number })}
        />
      </div>
      <div className="qcard__main">{body}</div>
    </li>
  );
}

export default memo(QuestionCard);
