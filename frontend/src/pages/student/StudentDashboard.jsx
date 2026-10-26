import { Link } from 'react-router-dom';
import { FiActivity, FiAward, FiClipboard, FiPercent, FiPlayCircle } from 'react-icons/fi';
import { getMyResults } from '../../api/results';
import { listStudentTests } from '../../api/studentTests';
import MyClasses from '../../components/classes/MyClasses';
import { EmptyState, ErrorState, PageHeader, PercentBar, Skeleton, StatCard } from '../../components/common';
import CodeEntryForm from '../../components/exam/CodeEntryForm';
import GradeNotice from '../../components/grades/GradeNotice';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import { formatPercent, fullName } from '../../utils/labels';
import { scoreLabel } from '../../utils/formatScore';
import { useI18n } from '../../i18n';
import TestCard from './TestCard';
import '../admin/Admin.css';
import './Student.css';

// O'rtacha natija uchun so'nggi shuncha urinish olinadi (backend max_page_size = 200); undan ko'p bo'lsa matnda aytiladi.
const RESULTS_LIMIT = 200;
const RECENT = 5;

function average(results) {
  if (!results.length) return null;
  return results.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0) / results.length;
}

function RecentResults({ state }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = state;
  const rows = (data?.results ?? []).slice(0, RECENT);
  return (
    <section className="admin-section" aria-labelledby="sec-recent" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-recent" className="admin-section__title">
          {t('student.dashboard.recent')}
        </h2>
        <Link to="/student/results" className="section-head__link">
          {t('student.dashboard.allResults')}
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} compact />
      ) : loading && !data ? (
        <div role="status">
          <span className="sr-only">{t('student.dashboard.resultsLoading')}</span>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={52} radius="12px" style={{ marginBottom: 8 }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<FiAward />} title={t('student.dashboard.noResultsTitle')} description={t('student.dashboard.noResultsDesc')} />
      ) : (
        <ul className="result-list">
          {rows.map((r) => (
            <li key={r.id} className="result-list__item">
              <div>
                <Link to={`/student/results/${r.id}`} className="cell-title">
                  {r.test_title}
                </Link>
                <span className="cell-sub">
                  {t('results.attemptNo', { n: r.attempt_number })} · {formatDate(r.finished_at, { withTime: true })}
                </span>
              </div>
              <div>
                <span className="cell-sub">
                  {scoreLabel(r.score, r.max_score)}
                </span>
                <PercentBar value={r.percentage} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AvailableTests({ state }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = state;
  const rows = data?.results ?? [];
  return (
    <section className="admin-section" aria-labelledby="sec-tests" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-tests" className="admin-section__title">
          {t('student.dashboard.available')}
        </h2>
        <Link to="/student/tests" className="section-head__link">
          {t('student.dashboard.all')}
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} compact />
      ) : loading && !data ? (
        <div role="status">
          <span className="sr-only">{t('student.tests.loading')}</span>
          <Skeleton height={170} radius="18px" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<FiClipboard />} title={t('student.tests.noActiveTitle')} description={t('student.dashboard.noTestsDesc')} />
      ) : (
        <div className="student-grid" style={{ gridTemplateColumns: '1fr' }}>
          {rows.map((row) => (
            <TestCard key={row.id} test={row} headingLevel={3} />
          ))}
        </div>
      )}
    </section>
  );
}

function Onboarding() {
  const { t } = useI18n();
  return (
    <section className="card card--accent student-onboard" aria-labelledby="student-onboard-title">
      <h2 id="student-onboard-title">{t('student.dashboard.onboardTitle')}</h2>
      <ol>
        <li>{t('student.dashboard.onboard1')}</li>
        <li>{t('student.dashboard.onboard2')}</li>
        <li>{t('student.dashboard.onboard3')}</li>
      </ol>
    </section>
  );
}

export default function StudentDashboard() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('student.dashboard.docTitle'));
  const { user } = useAuth();
  const tests = useAsync((signal) => listStudentTests({ page_size: 3 }, { signal }), 'student-dash-tests');
  const results = useAsync((signal) => getMyResults({ page_size: RESULTS_LIMIT }, { signal }), 'student-dash-results');

  const attempts = results.data?.count ?? 0;
  const avg = results.data ? average(results.data.results ?? []) : undefined;
  const averageHint = results.data && attempts > RESULTS_LIMIT ? t('student.dashboard.averageHint', { count: RESULTS_LIMIT }) : undefined;
  const brandNew = Boolean(tests.data) && Boolean(results.data) && tests.data.count === 0 && attempts === 0;

  return (
    <div className="admin-page student-page">
      <PageHeader
        title={t('student.dashboard.title')}
        description={tx('student.dashboard.welcome', { name: <strong>{fullName(user)}</strong> })}
        actions={
          <Link to="/student/tests" className="btn btn--primary btn--md">
            <FiPlayCircle aria-hidden="true" />
            <span className="btn__label">{t('student.dashboard.viewTests')}</span>
          </Link>
        }
      />

      <GradeNotice />

      {brandNew && <Onboarding />}

      <section className="admin-section" aria-labelledby="sec-kpi">
        <h2 id="sec-kpi" className="sr-only">
          {t('student.dashboard.kpi')}
        </h2>
        <div className="kpi-grid">
          <StatCard label={t('student.dashboard.available')} value={tests.data?.count} icon={<FiClipboard />} loading={tests.loading && !tests.data} tone="info" />
          <StatCard label={t('student.dashboard.kpiAttempts')} value={results.data ? attempts : undefined} icon={<FiActivity />} loading={results.loading && !results.data} />
          <StatCard
            label={t('student.dashboard.kpiAverage')}
            value={results.data ? (avg == null ? '—' : formatPercent(avg)) : undefined}
            hint={averageHint}
            icon={<FiPercent />}
            tone="success"
            loading={results.loading && !results.data}
          />
        </div>
      </section>

      <section className="card code-card" aria-labelledby="dash-code-title">
        <h2 id="dash-code-title">{t('student.codeTitle')}</h2>
        <p className="code-card__lead">{t('student.dashboard.codeLead')}</p>
        <CodeEntryForm />
      </section>

      <MyClasses className="admin-section" />

      <div className="student-split">
        <RecentResults state={results} />
        <AvailableTests state={tests} />
      </div>
    </div>
  );
}
