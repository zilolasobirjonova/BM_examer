import { forwardRef, useId, useState } from 'react';
import { FiFlag, FiImage, FiRefreshCw, FiX } from 'react-icons/fi';
import { Badge, Button, Modal } from '../../../components/common';
import MathRenderer from '../../../components/common/MathRenderer';
import ChoiceGroup from '../../../components/exam/ChoiceGroup';
import SaveStatus from '../../../components/exam/SaveStatus';
import { formatPoints } from '../../../utils/formatScore';

const TYPE_LABELS = { single: 'Bitta javob', multiple: "Bir nechta javob — barcha to'g'rilarini tanlang", true_false: "Rost / Yolg'on" };
const LEGENDS = {
  single: "Bitta to'g'ri javobni tanlang",
  multiple: "Barcha to'g'ri javoblarni tanlang",
  true_false: "Rost yoki Yolg'on ekanini tanlang",
};

/** Savol rasmi: yuklanmasa xato holati + qayta urinish; bosilsa Modal'da kattalashadi. */
function QuestionImage({ src }) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);

  if (failed) {
    return (
      <div className="qimg qimg--error" role="alert">
        <FiImage aria-hidden="true" />
        <span>Rasm yuklanmadi.</span>
        <Button
          variant="secondary"
          size="sm"
          icon={<FiRefreshCw aria-hidden="true" />}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Qayta yuklash
        </Button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="qimg" onClick={() => setZoom(true)} aria-label="Rasmni kattalashtirish">
        <img key={attempt} src={src} alt="Savol rasmi" className="qimg__img" loading="eager" decoding="async" onError={() => setFailed(true)} />
      </button>
      <Modal open={zoom} onClose={() => setZoom(false)} title="Savol rasmi" size="lg">
        <img src={src} alt="Savol rasmi (kattalashtirilgan)" className="qimg__zoom" decoding="async" />
      </Modal>
    </>
  );
}

/**
 * Bitta savol. Faqat JORIY savol render qilinadi (100 savolli testda ham tez).
 * Sarlavha (h2) fokus oladi — savol almashganda ekran o'quvchi "Savol 3 / 10" ni o'qiydi.
 */
const QuestionView = forwardRef(function QuestionView(
  { question, number, total, selected, onChange, onClear, flagged, onToggleFlag, locked, status, error },
  headingRef,
) {
  const headId = useId();
  const textId = useId();
  const multiple = question.question_type === 'multiple';
  const type = TYPE_LABELS[question.question_type] ? question.question_type : 'single';

  return (
    <article className="qview" aria-labelledby={headId}>
      <header className="qview__head">
        <h2 id={headId} ref={headingRef} tabIndex={-1} className="qview__title">
          Savol {number} / {total}
        </h2>
        <div className="qview__meta">
          <Badge variant="info">{formatPoints(question.points)} ball</Badge>
          <Badge variant={multiple ? 'warning' : 'neutral'}>{TYPE_LABELS[type]}</Badge>
        </div>
      </header>

      <div id={textId} className="qview__text">
        <MathRenderer text={question.text} />
      </div>
      {question.image && <QuestionImage key={question.id} src={question.image} />}

      <ChoiceGroup
        key={question.id}
        choices={question.choices}
        selected={selected}
        multiple={multiple}
        onChange={onChange}
        disabled={locked}
        legend={LEGENDS[type]}
        describedBy={textId}
      />

      <div className="qview__tools">
        <Button variant="ghost" size="sm" icon={<FiX aria-hidden="true" />} onClick={onClear} disabled={locked || selected.length === 0}>
          Javobni tozalash
        </Button>
        <Button
          variant={flagged ? 'secondary' : 'ghost'}
          size="sm"
          icon={<FiFlag aria-hidden="true" />}
          onClick={onToggleFlag}
          aria-pressed={flagged}
        >
          {flagged ? 'Belgi olib tashlash' : "Keyinroq ko'raman"}
        </Button>
        <SaveStatus status={status} error={error} />
      </div>
    </article>
  );
});

export default QuestionView;
