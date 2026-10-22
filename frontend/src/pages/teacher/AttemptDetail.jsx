import { memo, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getTest } from '../../api/tests';
import { FiCheck, FiX } from 'react-icons/fi';
import { getAttemptResult } from '../../api/results';
import { StudentGradeBadge } from '../../components/grades/GradeBadge';
import { StudentLevelBadge } from '../../components/language/LanguageBadge';
import { languageName, userLevelFor } from '../../utils/languageLevels';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import { DEVICE_SIGNAL_NOTE } from '../../utils/deviceSignal';
import { Badge, ErrorState, PageHeader, PercentBar, Skeleton, Switch } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate, formatDuration } from '../../utils/formatDate';
import { formatGrade, submitReasonInfo } from '../../utils/grades';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

/** Savol bo'yicha variantlar: har holat rang + belgi + MATN bilan beriladi. */
function ChoiceRow({ choice }) {
  const { is_correct: correct, selected } = choice;
  const classes = ['qchoice', 'achoice', correct && 'is-correct', selected && 'is-selected'].filter(Boolean).join(' ');
  return (
    <li className={classes}>
      <span className="qchoice__mark" aria-hidden="true">
        {correct ? <FiCheck /> : selected ? <FiX /> : null}
      </span>
      <MathRenderer className="qchoice__text" text={choice.text} />
      <span className="achoice__tags">
        {selected && <span className={`achoice__tag ${correct ? 'achoice__tag--right' : 'achoice__tag--wrong'}`}>Tanlangan{correct ? '' : ' (noto‘g‘ri)'}</span>}
        {correct && <span className="achoice__tag achoice__tag--right">To&apos;g&apos;ri javob</span>}
      </span>
    </li>
  );
}

const AttemptQuestion = memo(function AttemptQuestion({ item, number }) {
  const answered = (item.selected_choices || []).length > 0;
  return (
    <li className={`qcard aq card ${item.is_correct ? 'is-right' : 'is-wrong'}`} data-testid="attempt-question">
      <div className="qcard__meta">
        <span className="qcard__number">{number}.</span>
        <Badge variant="primary">{label(QUESTION_TYPE_LABELS, item.question_type)}</Badge>
        {item.is_correct ? (
          <Badge variant="success">
            <FiCheck aria-hidden="true" /> To&apos;g&apos;ri
          </Badge>
        ) : (
          <Badge variant="danger">
            <FiX aria-hidden="true" /> Noto&apos;g&apos;ri
          </Badge>
        )}
        <span className="aq__earned">
          {formatPoints(item.points_earned)} / {formatPoints(item.points)} ball
        </span>
      </div>
      <MathRenderer as="div" className="qcard__text" text={item.text} />
      {item.image && <img className="qcard__image" src={item.image} alt="Savolga ilova qilingan rasm" loading="lazy" decoding="async" />}
      <ul className="qchoices">
        {(item.choices || []).map((c) => (
          <ChoiceRow key={c.id} choice={c} />
        ))}
      </ul>
      {!answered && <p className="aq__note">O&apos;quvchi bu savolga javob bermagan.</p>}
    </li>
  );
});

export default function AttemptDetail() {
  const { id, attemptId } = useParams();
  const { data, error, reload } = useAsync((signal) => getAttemptResult(attemptId, { signal }), String(attemptId));
  const attempt = data && String(data.id) === String(attemptId) ? data : null;
  // Test tili (o'quvchining mos til darajasini ko'rsatish uchun). Xatoda jim: faqat qo'shimcha belgi.
  const { data: test } = useAsync((signal) => getTest(id, { signal }).catch(() => null), `attempt-test-${id}`);
  const [onlyWrong, setOnlyWrong] = useState(false);
  useDocumentTitle(attempt ? `${attempt.student?.full_name || 'Urinish'} — natija tafsiloti` : 'Urinish tafsiloti');

  const back = { to: `/teacher/tests/${id}?tab=results`, label: 'Natijalar' };
  const mismatch = Boolean(attempt) && String(attempt.test) !== String(id);

  const questions = useMemo(() => attempt?.questions ?? [], [attempt]);
  const visible = useMemo(() => (onlyWrong ? questions.map((q, i) => ({ q, n: i + 1 })).filter((x) => !x.q.is_correct) : questions.map((q, i) => ({ q, n: i + 1 }))), [questions, onlyWrong]);
  const wrongCount = useMemo(() => questions.filter((q) => !q.is_correct).length, [questions]);

  if (error || mismatch) {
    const notFound = mismatch || error?.status === 404;
    return (
      <div className="admin-page">
        <PageHeader title="Urinish tafsiloti" back={back} />
        <ErrorState
          title={notFound ? 'Urinish topilmadi' : "Urinishni yuklab bo'lmadi"}
          message={notFound ? "Bunday urinish mavjud emas yoki u sizning testingizga tegishli emas." : error.message}
          onRetry={notFound ? undefined : reload}
        />
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title="Urinish yuklanmoqda…" back={back} />
        <div className="card" role="status">
          <span className="sr-only">Urinish yuklanmoqda…</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
          <Skeleton height={14} width="80%" style={{ marginTop: 8 }} />
        </div>
      </div>
    );
  }

  const s = attempt.student || {};
  return (
    <div className="admin-page">
      <PageHeader
        title={`${s.full_name || 'O‘quvchi'} — ${attempt.attempt_number}-urinish`}
        back={back}
        description={`${attempt.test_title} (${attempt.test_code}) • @${s.username}${formatGrade(s.grade_level) ? ` • ${formatGrade(s.grade_level)}` : ''}`}
      />
      <dl className="attempt-facts">
        <div>
          <dt>Ball</dt>
          <dd>
            {formatPoints(attempt.score)} / {formatPoints(attempt.max_score)}
          </dd>
        </div>
        <div>
          <dt>Natija</dt>
          <dd>
            <PercentBar value={attempt.percentage} />
          </dd>
        </div>
        <div>
          <dt>To&apos;g&apos;ri javoblar</dt>
          <dd>
            {attempt.correct_answers ?? questions.filter((q) => q.is_correct).length} / {attempt.total_questions}
          </dd>
        </div>
        {formatGrade(s.grade_level) && (
          <div>
            <dt>Sinf darajasi</dt>
            <dd>
              <StudentGradeBadge level={s.grade_level} />
            </dd>
          </div>
        )}
        {test?.language && userLevelFor(s, test.language) && (
          <div>
            <dt>{languageName(test.language)} darajasi</dt>
            <dd>
              <StudentLevelBadge level={userLevelFor(s, test.language)} />
            </dd>
          </div>
        )}
        <div>
          <dt>Davomiyligi</dt>
          <dd>{attempt.duration_seconds == null ? '—' : formatDuration(attempt.duration_seconds)}</dd>
        </div>
        <div>
          <dt>Tab almashtirish</dt>
          <dd>{attempt.tab_switches > 0 ? <Badge variant="warning">{attempt.tab_switches} marta</Badge> : '0'}</dd>
        </div>
        <div>
          <dt>Qurilma almashtirish</dt>
          <dd>
            <DeviceSwitches value={attempt.device_switches} />
            {attempt.device_switches > 0 && <span className="cell-sub">{DEVICE_SIGNAL_NOTE}</span>}
          </dd>
        </div>
        {submitReasonInfo(attempt.submit_reason) && (
          <div>
            <dt>Yakunlanishi</dt>
            <dd>
              <SubmitReasonBadge reason={attempt.submit_reason} />
            </dd>
          </div>
        )}
        <div>
          <dt>Tugagan vaqt</dt>
          <dd>{formatDate(attempt.finished_at, { withTime: true })}</dd>
        </div>
      </dl>

      <section aria-labelledby="aq-title">
        <div className="attempt-filter">
          <h2 id="aq-title" className="admin-section__title">
            Savollar tahlili
          </h2>
          <Switch label={`Faqat xatolar (${wrongCount})`} checked={onlyWrong} onChange={setOnlyWrong} />
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {onlyWrong ? `${visible.length} ta xato savol ko'rsatilmoqda` : `${visible.length} ta savol ko'rsatilmoqda`}
        </p>
        {visible.length === 0 ? (
          <div className="card">
            <p className="aq__note" role="note">
              {questions.length === 0 ? "Bu testda savollar yo'q." : "Xato javoblar yo'q — barcha savollarga to'g'ri javob berilgan."}
            </p>
          </div>
        ) : (
          <ol className="qlist">
            {visible.map(({ q, n }) => (
              <AttemptQuestion key={q.question_id} item={q} number={n} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
