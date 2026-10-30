import { memo, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiCheck, FiX } from 'react-icons/fi';
import { getAttemptResult } from '../../api/results';
import { StudentGradeBadge } from '../../components/grades/GradeBadge';
import CertificateButton from '../../components/results/CertificateButton';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import { ShortAnswerReview } from '../../components/results/ShortAnswer';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import { deviceSignalNote } from '../../utils/deviceSignal';
import { Badge, ErrorState, PageHeader, PercentBar, Skeleton, Switch } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { useI18n } from '../../i18n';
import { formatDate, formatDuration } from '../../utils/formatDate';
import { formatGrade, submitReasonInfo } from '../../utils/grades';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { formatPoints, scoreLabel } from '../../utils/formatScore';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

/** Savol bo'yicha variantlar: har holat rang + belgi + MATN bilan beriladi. */
function ChoiceRow({ choice }) {
  const { t } = useI18n();
  const { is_correct: correct, selected } = choice;
  const classes = ['qchoice', 'achoice', correct && 'is-correct', selected && 'is-selected'].filter(Boolean).join(' ');
  return (
    <li className={classes}>
      <span className="qchoice__mark" aria-hidden="true">
        {correct ? <FiCheck /> : selected ? <FiX /> : null}
      </span>
      <MathRenderer className="qchoice__text" text={choice.text} />
      <span className="achoice__tags">
        {selected && <span className={`achoice__tag ${correct ? 'achoice__tag--right' : 'achoice__tag--wrong'}`}>{correct ? t('teacher.attempt.selected') : t('teacher.attempt.selectedWrong')}</span>}
        {correct && <span className="achoice__tag achoice__tag--right">{t('results.review.correctAnswer')}</span>}
      </span>
    </li>
  );
}

const AttemptQuestion = memo(function AttemptQuestion({ item, number }) {
  const { t } = useI18n();
  const shortAnswer = item.question_type === 'short_answer';
  const answered = (item.selected_choices || []).length > 0;
  return (
    <li className={`qcard aq card ${item.is_correct ? 'is-right' : 'is-wrong'}`} data-testid="attempt-question">
      <div className="qcard__meta">
        <span className="qcard__number">{number}.</span>
        <Badge variant="primary">{label(QUESTION_TYPE_LABELS, item.question_type)}</Badge>
        {item.is_correct ? (
          <Badge variant="success">
            <FiCheck aria-hidden="true" /> {t('results.badge.correct')}
          </Badge>
        ) : (
          <Badge variant="danger">
            <FiX aria-hidden="true" /> {t('results.badge.wrong')}
          </Badge>
        )}
        <span className="aq__earned">
          {scoreLabel(item.points_earned, item.points)}
        </span>
      </div>
      <MathRenderer as="div" className="qcard__text" text={item.text} />
      {item.image && <img className="qcard__image" src={item.image} alt={t('results.review.imageAlt')} loading="lazy" decoding="async" />}
      {shortAnswer ? (
        <ShortAnswerReview item={item} />
      ) : (
        <>
          <ul className="qchoices">
            {(item.choices || []).map((c) => (
              <ChoiceRow key={c.id} choice={c} />
            ))}
          </ul>
          {!answered && <p className="aq__note">{t('teacher.attempt.unanswered')}</p>}
        </>
      )}
    </li>
  );
});

export default function AttemptDetail() {
  const { t } = useI18n();
  const { id, attemptId } = useParams();
  const { data, error, reload } = useAsync((signal) => getAttemptResult(attemptId, { signal }), String(attemptId));
  const attempt = data && String(data.id) === String(attemptId) ? data : null;
  const [onlyWrong, setOnlyWrong] = useState(false);
  useDocumentTitle(attempt ? t('teacher.attempt.docTitle', { name: attempt.student?.full_name || t('teacher.attempt.attemptWord') }) : t('teacher.attempt.title'));

  const back = { to: `/teacher/tests/${id}?tab=results`, label: t('teacher.common.results') };
  const mismatch = Boolean(attempt) && String(attempt.test) !== String(id);

  const questions = useMemo(() => attempt?.questions ?? [], [attempt]);
  const visible = useMemo(() => (onlyWrong ? questions.map((q, i) => ({ q, n: i + 1 })).filter((x) => !x.q.is_correct) : questions.map((q, i) => ({ q, n: i + 1 }))), [questions, onlyWrong]);
  const wrongCount = useMemo(() => questions.filter((q) => !q.is_correct).length, [questions]);

  if (error || mismatch) {
    const notFound = mismatch || error?.status === 404;
    return (
      <div className="admin-page">
        <PageHeader title={t('teacher.attempt.title')} back={back} />
        <ErrorState
          title={notFound ? t('teacher.attempt.notFound') : t('teacher.attempt.loadFailed')}
          message={notFound ? t('teacher.attempt.notFoundText') : error.message}
          onRetry={notFound ? undefined : reload}
        />
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title={t('teacher.attempt.loading')} back={back} />
        <div className="card" role="status">
          <span className="sr-only">{t('teacher.attempt.loading')}</span>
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
        title={`${s.full_name || t('teacher.attempt.studentFallback')} — ${t('results.attemptNo', { n: attempt.attempt_number })}`}
        back={back}
        description={`${attempt.test_title} (${attempt.test_code}) • @${s.username}${formatGrade(s.grade_level) ? ` • ${formatGrade(s.grade_level)}` : ''}`}
        actions={attempt.finished_at ? <CertificateButton attemptId={attempt.id} /> : null}
      />
      <dl className="attempt-facts">
        <div>
          <dt>{t('teacher.results.score')}</dt>
          <dd>
            {formatPoints(attempt.score)} / {formatPoints(attempt.max_score)}
          </dd>
        </div>
        <div>
          <dt>{t('teacher.results.result')}</dt>
          <dd>
            <PercentBar value={attempt.percentage} />
          </dd>
        </div>
        <div>
          <dt>{t('teacher.attempt.correctAnswers')}</dt>
          <dd>
            {attempt.correct_answers ?? questions.filter((q) => q.is_correct).length} / {attempt.total_questions}
          </dd>
        </div>
        {formatGrade(s.grade_level) && (
          <div>
            <dt>{t('teacher.attempt.gradeLevel')}</dt>
            <dd>
              <StudentGradeBadge level={s.grade_level} />
            </dd>
          </div>
        )}
        <div>
          <dt>{t('teacher.tests.colDuration')}</dt>
          <dd>{attempt.duration_seconds == null ? '—' : formatDuration(attempt.duration_seconds)}</dd>
        </div>
        <div>
          <dt>{t('teacher.results.tabSwitches')}</dt>
          <dd>{attempt.tab_switches > 0 ? <Badge variant="warning">{t('teacher.common.times', { count: attempt.tab_switches })}</Badge> : '0'}</dd>
        </div>
        <div>
          <dt>{t('teacher.results.deviceSwitches')}</dt>
          <dd>
            <DeviceSwitches value={attempt.device_switches} />
            {attempt.device_switches > 0 && <span className="cell-sub">{deviceSignalNote()}</span>}
          </dd>
        </div>
        {submitReasonInfo(attempt.submit_reason) && (
          <div>
            <dt>{t('teacher.results.submitReason')}</dt>
            <dd>
              <SubmitReasonBadge reason={attempt.submit_reason} />
            </dd>
          </div>
        )}
        <div>
          <dt>{t('teacher.results.finishedAt')}</dt>
          <dd>{formatDate(attempt.finished_at, { withTime: true })}</dd>
        </div>
      </dl>

      <section aria-labelledby="aq-title">
        <div className="attempt-filter">
          <h2 id="aq-title" className="admin-section__title">
            {t('results.review.title')}
          </h2>
          <Switch label={t('results.review.onlyWrong', { count: wrongCount })} checked={onlyWrong} onChange={setOnlyWrong} />
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {onlyWrong ? t('results.review.showingWrong', { count: visible.length }) : t('results.review.showing', { count: visible.length })}
        </p>
        {visible.length === 0 ? (
          <div className="card">
            <p className="aq__note" role="note">
              {questions.length === 0 ? t('results.review.noQuestions') : t('teacher.attempt.noWrong')}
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
