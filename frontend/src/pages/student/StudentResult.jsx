import { Link, useLocation, useParams } from 'react-router-dom';
import { FiHome, FiInfo, FiLock, FiRepeat, FiList } from 'react-icons/fi';
import { getAttemptResult } from '../../api/results';
import { getStudentTest } from '../../api/studentTests';
import { ErrorState, PageHeader, PercentBar, Skeleton } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import { formatPercent, formatSeconds } from '../../utils/labels';
import { formatScore } from '../../utils/results';
import { attemptsInfo, revealConditionText } from '../../utils/studentTests';
import '../admin/Admin.css';
import './Student.css';

/**
 * Topshirilgandan keyingi natija (6a: minimal). Ma'lumot router state'dagi submit javobidan (darhol) va
 * GET /results/attempt/{id}/ dan (yangilash/qayta kirish) olinadi; server javobi ustun.
 */
export default function StudentResult() {
  const { attemptId } = useParams();
  const location = useLocation();
  const valid = /^\d{1,18}$/.test(attemptId || '');
  const fetched = useAsync(
    (signal) => (valid ? getAttemptResult(attemptId, { signal }) : Promise.reject({ isAxiosError: true, response: { status: 404, data: {} } })),
    `student-result-${attemptId}`,
  );

  const stateResult = location.state?.result;
  const notice = location.state?.notice;
  const placeholder = stateResult && String(stateResult.id) === String(attemptId) ? stateResult : null;
  const result = fetched.data ?? placeholder;
  useDocumentTitle(result ? `Natija: ${result.test_title}` : 'Natija');

  const testId = result?.test ?? null;
  const testState = useAsync(
    (signal) => (testId ? getStudentTest(testId, { signal }).catch((e) => (signal.aborted ? Promise.reject(e) : null)) : Promise.resolve(null)),
    `student-result-test-${testId}`,
  );
  const test = testState.data;
  const info = test ? attemptsInfo(test) : null;

  if (!result) {
    if (fetched.error) {
      const st = fetched.error.status;
      return (
        <div className="admin-page student-page">
          <PageHeader title="Natija" back={{ to: '/student/tests', label: 'Testlar' }} />
          <ErrorState
            title={st === 404 ? 'Natija topilmadi' : st === 403 ? 'Natija hali tayyor emas' : "Natijani yuklab bo'lmadi"}
            message={fetched.error.message}
            onRetry={st === 404 || st === 403 ? undefined : fetched.reload}
          />
        </div>
      );
    }
    return (
      <div className="admin-page student-page" role="status" aria-busy="true">
        <span className="sr-only">Natija yuklanmoqda…</span>
        <Skeleton width="50%" height={32} />
        <Skeleton height={160} radius="18px" style={{ marginTop: 16 }} />
      </div>
    );
  }

  const locked = Boolean(result.answers_locked);
  const hasCorrect = result.correct_answers != null && !locked;
  const ignored = Array.isArray(result.ignored_answers) ? result.ignored_answers.length : 0;

  return (
    <div className="admin-page student-page">
      <PageHeader
        title="Test yakunlandi"
        description={`${result.test_title} · ${result.attempt_number}-urinish`}
        back={{ to: '/student/tests', label: 'Testlar' }}
      />

      {notice && (
        <p className="result-note" role="status">
          <FiInfo aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <section className="card card--accent" aria-labelledby="result-title">
        <h2 id="result-title" className="sr-only">
          Natijangiz
        </h2>
        <div className="result-hero">
          <div>
            <p className="result-hero__percent" aria-label={`Natija: ${formatPercent(result.percentage)}`}>
              {formatPercent(result.percentage)}
            </p>
            <p className="result-hero__score">
              {formatScore(result.score)} / {formatScore(result.max_score)} ball
            </p>
          </div>
          <div className="result-hero__bar">
            <PercentBar value={result.percentage} />
          </div>
        </div>

        <dl className="attempt-facts">
          {hasCorrect && (
            <div>
              <dt>To&apos;g&apos;ri javoblar</dt>
              <dd>
                {result.correct_answers} / {result.total_questions}
              </dd>
            </div>
          )}
          <div>
            <dt>Savollar soni</dt>
            <dd>{result.total_questions}</dd>
          </div>
          <div>
            <dt>Sarflangan vaqt</dt>
            <dd>{formatSeconds(result.duration_seconds)}</dd>
          </div>
          <div>
            <dt>Tugatilgan</dt>
            <dd>{formatDate(result.finished_at, { withTime: true })}</dd>
          </div>
        </dl>
      </section>

      {locked && (
        <p className="result-note" style={{ marginTop: 16 }}>
          <FiLock aria-hidden="true" />
          <span>{revealConditionText(result.reveal_condition)}</span>
        </p>
      )}
      {ignored > 0 && (
        <p className="result-note" style={{ marginTop: 16 }} role="status">
          <FiInfo aria-hidden="true" />
          <span>Vaqt tugaganidan keyin yuborilgan {ignored} ta javob hisobga olinmadi.</span>
        </p>
      )}
      {!locked && result.show_results !== 'score_only' && Array.isArray(result.questions) && (
        <p className="result-note" style={{ marginTop: 16 }}>
          <FiInfo aria-hidden="true" />
          <span>Savollar bo&apos;yicha batafsil tahlil keyingi yangilanishda &quot;Natijalarim&quot; bo&apos;limiga qo&apos;shiladi.</span>
        </p>
      )}

      <div className="result-actions">
        <Link to="/student/tests" className="btn btn--primary btn--md">
          <FiList aria-hidden="true" />
          <span className="btn__label">Testlarga qaytish</span>
        </Link>
        {test && info && !info.exhausted && (
          <Link to={`/student/tests/${test.id}`} className="btn btn--secondary btn--md">
            <FiRepeat aria-hidden="true" />
            <span className="btn__label">Qayta urinish{info.remaining != null ? ` (qolgan: ${info.remaining})` : ''}</span>
          </Link>
        )}
        <Link to="/student" className="btn btn--secondary btn--md">
          <FiHome aria-hidden="true" />
          <span className="btn__label">Bosh sahifa</span>
        </Link>
      </div>
      {test && info?.exhausted && (
        <p className="test-card__note" style={{ marginTop: 10 }}>
          Bu testga urinishlar tugagan.
        </p>
      )}
    </div>
  );
}
