import { FiCheck, FiEyeOff, FiLock, FiUnlock, FiX } from 'react-icons/fi';
import Badge from '../common/Badge';
import { useT } from '../../i18n';

/** To'g'ri / noto'g'ri belgisi: ma'no rang + ikonka + MATN bilan beriladi. */
export function ResultBadge({ correct }) {
  const t = useT();
  return correct ? (
    <Badge variant="success">
      <FiCheck aria-hidden="true" /> {t('results.badge.correct')}
    </Badge>
  ) : (
    <Badge variant="danger">
      <FiX aria-hidden="true" /> {t('results.badge.wrong')}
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
  const t = useT();
  const meta = STATE_META[state] || STATE_META.score_only;
  const Icon = meta.Icon;
  return (
    <Badge variant={meta.variant}>
      <Icon aria-hidden="true" /> {t(`results.answersState.${STATE_META[state] ? state : 'score_only'}`)}
    </Badge>
  );
}

export default ResultBadge;
