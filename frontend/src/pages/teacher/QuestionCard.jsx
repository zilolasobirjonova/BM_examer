import { memo } from 'react';
import { FiCheck, FiCopy, FiEdit2, FiTrash2 } from 'react-icons/fi';
import { Badge, Button } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';

/**
 * Savol kartasi. To'g'ri variant FAQAT rang bilan emas: belgi (✓) + "To'g'ri javob" matni + rangli ramka.
 * `memo`: 100+ savolli ro'yxatda faqat o'zgargan karta qayta chiziladi (KaTeX qimmat).
 */
function QuestionCard({ question, number, editable, onEdit, onDelete, onDuplicate, duplicating = false, selectable = false, selected = false, onToggle }) {
  const q = question;
  const body = (
    <>
      <div className="qcard__meta">
        <span className="qcard__number">{number}.</span>
        <Badge variant="primary">{label(QUESTION_TYPE_LABELS, q.question_type)}</Badge>
        <Badge variant={DIFFICULTY_VARIANTS[q.difficulty]}>{label(DIFFICULTY_LABELS, q.difficulty)}</Badge>
        <span className="qcard__points">{formatPoints(q.points)} ball</span>
      </div>
      <MathRenderer as="div" className="qcard__text" text={q.text} />
      {q.image && <img className="qcard__image" src={q.image} alt="Savolga ilova qilingan rasm" loading="lazy" decoding="async" />}
      <ul className="qchoices">
        {(q.choices || []).map((c) => (
          <li key={c.id} className={`qchoice ${c.is_correct ? 'is-correct' : ''}`}>
            <span className="qchoice__mark" aria-hidden="true">
              {c.is_correct ? <FiCheck /> : null}
            </span>
            <MathRenderer className="qchoice__text" text={c.text} />
            {c.is_correct && <span className="qchoice__tag">To&apos;g&apos;ri javob</span>}
          </li>
        ))}
      </ul>
      {editable && (
        <div className="qcard__actions">
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => onEdit(q)} aria-label={`Tahrirlash: ${number}-savol`}>
            Tahrirlash
          </Button>
          {onDuplicate && (
            <Button variant="secondary" size="sm" icon={<FiCopy aria-hidden="true" />} onClick={() => onDuplicate(q)} loading={duplicating} aria-label={`Nusxa: ${number}-savol`}>
              Nusxa
            </Button>
          )}
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => onDelete(q)} aria-label={`O'chirish: ${number}-savol`}>
            O&apos;chirish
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
          aria-label={`${number}-savolni tanlash`}
        />
      </div>
      <div className="qcard__main">{body}</div>
    </li>
  );
}

export default memo(QuestionCard);
