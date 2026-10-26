import { useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { FiEyeOff, FiHome, FiInfo, FiList, FiRepeat, FiTrendingUp } from 'react-icons/fi';
import { getAttemptResult, getMyResults } from '../../api/results';
import { getStudentTest } from '../../api/studentTests';
import { ErrorState, PageHeader, PercentBar, Skeleton } from '../../components/common';
import AnswerReview from '../../components/results/AnswerReview';
import AnswersLockedNotice from '../../components/results/AnswersLockedNotice';
import CertificateButton from '../../components/results/CertificateButton';
import AttemptNav from '../../components/results/AttemptNav';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import { submitReasonInfo } from '../../utils/grades';
import { formatPercent, formatSeconds } from '../../utils/labels';
import { lockInfo, neighbours, OVERVIEW_LIMIT } from '../../utils/studentResults';
import { scoreLabel } from '../../utils/formatScore';
import { useI18n } from '../../i18n';
import '../admin/Admin.css';
import './Student.css';

function errorCopy(status, t) {
  if (status === 404) return { title: t('student.result.notFoundTitle'), message: t('student.result.notFoundMessage') };
  if (status === 403) return { title: t('student.result.notReadyTitle'), message: t('student.result.notReadyMessage') };
  return { title: t('student.result.loadFailed'), message: null };
}

/**
 * Urinish natijasi va tahlili. Ma'lumot DOIM serverdan (GET /results/attempt/{id}/); router state'dagi submit javobi
 * faqat birinchi chizish uchun (sarlavha/ball) — savollar tahlili va qulf holati faqat server javobidan olinadi.
 * Javoblar holatlari: qulflangan (hech qanday to'g'ri javob matni yo'q), faqat ball, correct_answers, detailed.
 */
export default function StudentResult() {
  const { t } = useI18n();
  const BACK = { to: '/student/results', label: t('layout.nav.myResults') };
  const { attemptId } = useParams();
  const location = useLocation();
  const valid = /^[1-9]\d{0,17}$/.test(attemptId || '');
  const fetched = useAsync(
    (signal) => (valid ? getAttemptResult(attemptId, { signal }) : Promise.reject({ isAxiosError: true, response: { status: 404, data: {} } })),
    `student-result-${attemptId}`,
  );

  const stateResult = location.state?.result;
  const notice = location.state?.notice;
  const placeholder = stateResult && String(stateResult.id) === String(attemptId) ? stateResult : null;
  // useAsync yuklanayotganda OLDINGI ma'lumotni saqlaydi: boshqa urinishniki bo'lsa ko'rsatilmaydi.
  const server = fetched.data && String(fetched.data.id) === String(attemptId) ? fetched.data : null;
  const result = server ?? placeholder;
  useDocumentTitle(result ? t('student.result.docTitleNamed', { title: result.test_title }) : t('student.result.docTitle'));

  const testId = result?.test ?? null;
  const locked = Boolean(server?.answers_locked);
  const scoreOnly = Boolean(server) && !locked && server.show_results === 'score_only';
  // Limit/qolgan urinishlar faqat faol testda ma'noga ega: qulflangan yoki faqat-ball natijada (aks holda qayta urinish yo'q).
  const needTest = Boolean(testId) && (locked || scoreOnly);
  const testState = useAsync(
    (signal) => (needTest ? getStudentTest(testId, { signal }).catch((e) => (signal.aborted ? Promise.reject(e) : null)) : Promise.resolve(null)),
    `student-result-test-${needTest ? testId : 'none'}`,
  );
  const test = needTest ? testState.data : null;
  const info = lockInfo(test);

  // Shu testning boshqa urinishlari (oldingi/keyingi). Muvaffaqiyatsiz bo'lsa navigatsiya shunchaki yashiriladi.
  const siblings = useAsync(
    (signal) => (testId ? getMyResults({ test: testId, page_size: OVERVIEW_LIMIT, ordering: 'finished_at' }, { signal }).catch((e) => (signal.aborted ? Promise.reject(e) : null)) : Promise.resolve(null)),
    `student-result-siblings-${testId}`,
  );
  const nav = useMemo(() => (siblings.data?.results ? neighbours(siblings.data.results, attemptId) : null), [siblings.data, attemptId]);

  if (!result) {
    if (fetched.error) {
      const st = fetched.error.status;
      const copy = errorCopy(st, t);
      return (
        <div className="admin-page student-page">
          <PageHeader title={t('student.result.docTitle')} back={BACK} />
          <ErrorState title={copy.title} message={copy.message || fetched.error.message} onRetry={st === 404 || st === 403 ? undefined : fetched.reload} />
        </div>
      );
    }
    return (
      <div className="admin-page student-page" role="status" aria-busy="true">
        <span className="sr-only">{t('student.result.loading')}</span>
        <Skeleton width="50%" height={32} />
        <Skeleton height={160} radius="18px" style={{ marginTop: 16 }} />
      </div>
    );
  }

  const justSubmitted = Boolean(placeholder);
  const reasonSource = result.submit_reason ?? server?.submit_reason;
  const hasCorrect = server != null && !locked && server.correct_answers != null;
  const ignored = Array.isArray(result.ignored_answers) ? result.ignored_answers.length : 0;
  const questions = server && !locked && Array.isArray(server.questions) ? server.questions : null;
  const leaderboardTo = `/student/tests/${result.test}/leaderboard`;
  const canRetry = Boolean(test) && !locked && !info.exhausted;
  const analysisFailed = !server && fetched.error;
  // Server javobi ustun; submit javobi (placeholder) faqat birinchi chizish uchun. Faqat aniq `true` bo'lsa tugma chiqadi.
  const certificate = (server?.certificate_available ?? result.certificate_available) === true;

  return (
    <div className="admin-page student-page">
      <PageHeader
        title={justSubmitted ? t('student.result.finished') : result.test_title}
        description={
          justSubmitted
            ? `${result.test_title} · ${t('results.attemptNo', { n: result.attempt_number })}`
            : `${t('results.attemptNo', { n: result.attempt_number })} · ${formatDate(result.finished_at, { withTime: true })}`
        }
        back={BACK}
      />

      {notice && (
        <p className="result-note" role="status">
          <FiInfo aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <AttemptNav nav={nav} />

      <section className="card card--accent" aria-labelledby="result-title">
        <h2 id="result-title" className="sr-only">
          {t('student.result.yourResult')}
        </h2>
        <div className="result-hero">
          <div>
            <p className="result-hero__percent" aria-label={t('student.result.percentAria', { percent: formatPercent(result.percentage) })}>
              {formatPercent(result.percentage)}
            </p>
            <p className="result-hero__score">
              {scoreLabel(result.score, result.max_score)}
            </p>
          </div>
          <div className="result-hero__bar">
            <PercentBar value={result.percentage} />
          </div>
        </div>

        <dl className="attempt-facts">
          {hasCorrect && (
            <div>
              <dt>{t('student.result.correct')}</dt>
              <dd>
                {server.correct_answers} / {result.total_questions}
              </dd>
            </div>
          )}
          <div>
            <dt>{t('student.detail.questionsCount')}</dt>
            <dd>{result.total_questions}</dd>
          </div>
          <div>
            <dt>{t('student.result.timeSpent')}</dt>
            <dd>{formatSeconds(result.duration_seconds)}</dd>
          </div>
          {result.started_at && (
            <div>
              <dt>{t('student.result.started')}</dt>
              <dd>{formatDate(result.started_at, { withTime: true })}</dd>
            </div>
          )}
          <div>
            <dt>{t('student.result.ended')}</dt>
            <dd>{formatDate(result.finished_at, { withTime: true })}</dd>
          </div>
          {submitReasonInfo(reasonSource) && (
            <div>
              <dt>{t('student.results.colReason')}</dt>
              <dd>
                <SubmitReasonBadge reason={reasonSource} />
              </dd>
            </div>
          )}
        </dl>
        <p className="result-hint">{t('student.result.hint')}</p>
      </section>

      {ignored > 0 && (
        <p className="result-note" style={{ marginTop: 16 }} role="status">
          <FiInfo aria-hidden="true" />
          <span>{t('student.result.ignored', { count: ignored })}</span>
        </p>
      )}

      {analysisFailed && (
        <div style={{ marginTop: 16 }}>
          <ErrorState compact title={t('student.result.answersFailed')} message={fetched.error.message} onRetry={fetched.reload} />
        </div>
      )}
      {!server && !fetched.error && (
        <div role="status" aria-busy="true" style={{ marginTop: 16 }}>
          <span className="sr-only">{t('student.result.analysisLoading')}</span>
          <Skeleton height={90} radius="18px" />
        </div>
      )}

      {locked && <AnswersLockedNotice revealCondition={server.reveal_condition} test={test} testId={result.test} />}

      {scoreOnly && (
        <p className="result-note" style={{ marginTop: 16 }}>
          <FiEyeOff aria-hidden="true" />
          <span>{t('student.result.scoreOnlyNote')}</span>
        </p>
      )}

      {questions && <AnswerReview key={server.id} questions={questions} level={server.show_results} />}

      <div className="result-actions">
        {certificate && <CertificateButton attemptId={result.id} variant="primary" />}
        <Link to="/student/results" className={`btn ${certificate ? 'btn--secondary' : 'btn--primary'} btn--md`}>
          <FiList aria-hidden="true" />
          <span className="btn__label">{t('student.result.allMine')}</span>
        </Link>
        <Link to={leaderboardTo} className="btn btn--secondary btn--md">
          <FiTrendingUp aria-hidden="true" />
          <span className="btn__label">{t('student.result.viewRanking')}</span>
        </Link>
        {canRetry && (
          <Link to={`/student/tests/${result.test}`} className="btn btn--secondary btn--md">
            <FiRepeat aria-hidden="true" />
            <span className="btn__label">{t('results.retry')}{info.remaining != null ? ` ${t('results.retryRemaining', { count: info.remaining })}` : ''}</span>
          </Link>
        )}
        <Link to="/student/tests" className="btn btn--secondary btn--md">
          <span className="btn__label">{t('student.result.backToTests')}</span>
        </Link>
        <Link to="/student" className="btn btn--secondary btn--md">
          <FiHome aria-hidden="true" />
          <span className="btn__label">{t('common.home')}</span>
        </Link>
      </div>
      {test && info.exhausted && (
        <p className="test-card__note" style={{ marginTop: 10 }}>
          {t('student.result.exhaustedNote')}
        </p>
      )}
    </div>
  );
}
