import { forwardRef, useId, useState } from 'react';
import { FiFlag, FiImage, FiRefreshCw, FiX } from 'react-icons/fi';
import { Badge, Button, Modal } from '../../../components/common';
import MathRenderer from '../../../components/common/MathRenderer';
import ChoiceGroup from '../../../components/exam/ChoiceGroup';
import TextAnswer from '../../../components/exam/TextAnswer';
import SaveStatus from '../../../components/exam/SaveStatus';
import { pointsLabel } from '../../../utils/formatScore';
import { useT } from '../../../i18n';

// Savol turi (yorliq va legend) kalitlari: exam.question.type.* / exam.question.legend.*
const KNOWN_TYPES = ['single', 'multiple', 'true_false', 'short_answer'];

/** Savol rasmi: yuklanmasa xato holati + qayta urinish; bosilsa Modal'da kattalashadi. */
function QuestionImage({ src }) {
  const t = useT();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);

  if (failed) {
    return (
      <div className="qimg qimg--error" role="alert">
        <FiImage aria-hidden="true" />
        <span>{t('exam.question.imageFailed')}</span>
        <Button
          variant="secondary"
          size="sm"
          icon={<FiRefreshCw aria-hidden="true" />}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {t('exam.question.imageRetry')}
        </Button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="qimg" onClick={() => setZoom(true)} aria-label={t('exam.question.imageZoom')}>
        <img key={attempt} src={src} alt={t('exam.question.imageAlt')} className="qimg__img" loading="eager" decoding="async" onError={() => setFailed(true)} />
      </button>
      <Modal open={zoom} onClose={() => setZoom(false)} title={t('exam.question.imageAlt')} size="lg">
        <img src={src} alt={t('exam.question.imageZoomedAlt')} className="qimg__zoom" decoding="async" />
      </Modal>
    </>
  );
}

/**
 * Bitta savol. Faqat JORIY savol render qilinadi (100 savolli testda ham tez).
 * Sarlavha (h2) fokus oladi — savol almashganda ekran o'quvchi "Savol 3 / 10" ni o'qiydi.
 */
const QuestionView = forwardRef(function QuestionView(
  { question, number, total, selected, onChange, onCommit, onClear, flagged, onToggleFlag, locked, status, error },
  headingRef,
) {
  const t = useT();
  const headId = useId();
  const textId = useId();
  const multiple = question.question_type === 'multiple';
  const shortAnswer = question.question_type === 'short_answer';
  const type = KNOWN_TYPES.includes(question.question_type) ? question.question_type : 'single';

  return (
    <article className="qview" aria-labelledby={headId}>
      <header className="qview__head">
        <h2 id={headId} ref={headingRef} tabIndex={-1} className="qview__title">
          {t('exam.question.title', { number, total })}
        </h2>
        <div className="qview__meta">
          <Badge variant="info">{pointsLabel(question.points)}</Badge>
          <Badge variant={multiple ? 'warning' : 'neutral'}>{t(`exam.question.type.${type}`)}</Badge>
        </div>
      </header>

      <div id={textId} className="qview__text">
        <MathRenderer text={question.text} />
      </div>
      {question.image && <QuestionImage key={question.id} src={question.image} />}

      {shortAnswer ? (
        <TextAnswer
          key={question.id}
          value={typeof selected === 'string' ? selected : ''}
          onChange={onChange}
          onCommit={onCommit}
          disabled={locked}
          describedBy={textId}
        />
      ) : (
        <ChoiceGroup
          key={question.id}
          choices={question.choices}
          selected={selected}
          multiple={multiple}
          onChange={onChange}
          disabled={locked}
          legend={t(`exam.question.legend.${type}`)}
          describedBy={textId}
        />
      )}

      <div className="qview__tools">
        <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={onClear} disabled={locked || selected.length === 0}>
          {t('exam.question.clear')}
        </Button>
        <Button
          variant={flagged ? 'secondary' : 'ghost'}
          size="sm"
          icon={<FiFlag aria-hidden="true" />}
          onClick={onToggleFlag}
          aria-pressed={flagged}
        >
          {flagged ? t('exam.question.unflag') : t('exam.question.flag')}
        </Button>
        <SaveStatus status={status} error={error} />
      </div>
    </article>
  );
});

export default QuestionView;
