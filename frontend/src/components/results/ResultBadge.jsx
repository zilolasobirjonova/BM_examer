import { FiCheck, FiEyeOff, FiLock, FiUnlock, FiX } from 'react-icons/fi';
import Badge from '../common/Badge';
import { ANSWERS_STATE_LABELS } from '../../utils/studentResults';

/** To'g'ri / noto'g'ri belgisi: ma'no rang + ikonka + MATN bilan beriladi. */
export function ResultBadge({ correct }) {
  return correct ? (
    <Badge variant="success">
      <FiCheck aria-hidden="true" /> To&apos;g&apos;ri
    </Badge>
  ) : (
    <Badge variant="danger">
      <FiX aria-hidden="true" /> Noto&apos;g&apos;ri
    </Badge>
  );
}

const STATE_META = {
  locked: { variant: 'warning', Icon: FiLock },
  open: { variant: 'success', Icon: FiUnlock },
  score_only: { variant: 'neutral', Icon: FiEyeOff },
};

/** Javoblar holati belgisi: 'locked' | 'open' | 'score_only' (qarang `answersState`). */
export function AnswersStateBadge({ state }) {
  const meta = STATE_META[state] || STATE_META.score_only;
  const Icon = meta.Icon;
  return (
    <Badge variant={meta.variant}>
      <Icon aria-hidden="true" /> {ANSWERS_STATE_LABELS[state] || ANSWERS_STATE_LABELS.score_only}
    </Badge>
  );
}

export default ResultBadge;
