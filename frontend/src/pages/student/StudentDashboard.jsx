import { Link } from 'react-router-dom';
import { FiActivity, FiAward, FiClipboard, FiPercent, FiPlayCircle } from 'react-icons/fi';
import { getMyResults } from '../../api/results';
import { listStudentTests } from '../../api/studentTests';
import MyClasses from '../../components/classes/MyClasses';
import { EmptyState, ErrorState, PageHeader, PercentBar, Skeleton, StatCard } from '../../components/common';
import CodeEntryForm from '../../components/exam/CodeEntryForm';
import GradeNotice from '../../components/grades/GradeNotice';
import LanguageNotice from '../../components/language/LanguageNotice';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import { formatPercent, fullName } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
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
  const { data, error, loading, reload } = state;
  const rows = (data?.results ?? []).slice(0, RECENT);
  return (
    <section className="admin-section" aria-labelledby="sec-recent" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-recent" className="admin-section__title">
          So&apos;nggi natijalar
        </h2>
        <Link to="/student/results" className="section-head__link">
          Barcha natijalar
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} compact />
      ) : loading && !data ? (
        <div role="status">
          <span className="sr-only">Natijalar yuklanmoqda…</span>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={52} radius="12px" style={{ marginBottom: 8 }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<FiAward />} title="Hali test topshirmagansiz" description="Birinchi testni yeching — natijangiz shu yerda ko'rinadi." />
      ) : (
        <ul className="result-list">
          {rows.map((r) => (
            <li key={r.id} className="result-list__item">
              <div>
                <Link to={`/student/results/${r.id}`} className="cell-title">
                  {r.test_title}
                </Link>
                <span className="cell-sub">
                  {r.attempt_number}-urinish · {formatDate(r.finished_at, { withTime: true })}
                </span>
              </div>
              <div>
                <span className="cell-sub">
                  {formatPoints(r.score)} / {formatPoints(r.max_score)} ball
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
  const { data, error, loading, reload } = state;
  const rows = data?.results ?? [];
  return (
    <section className="admin-section" aria-labelledby="sec-tests" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-tests" className="admin-section__title">
          Mavjud testlar
        </h2>
        <Link to="/student/tests" className="section-head__link">
          Hammasi
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} compact />
      ) : loading && !data ? (
        <div role="status">
          <span className="sr-only">Testlar yuklanmoqda…</span>
          <Skeleton height={170} radius="18px" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<FiClipboard />} title="Hozircha faol testlar yo‘q" description="O'qituvchingiz test faollashtirgach shu yerda ko'rinadi." />
      ) : (
        <div className="student-grid" style={{ gridTemplateColumns: '1fr' }}>
          {rows.map((t) => (
            <TestCard key={t.id} test={t} headingLevel={3} />
          ))}
        </div>
      )}
    </section>
  );
}

function Onboarding() {
  return (
    <section className="card card--accent student-onboard" aria-labelledby="student-onboard-title">
      <h2 id="student-onboard-title">Boshlaymiz: birinchi testingizni yeching</h2>
      <ol>
        <li>O&apos;qituvchingizdan test kodini oling (masalan, BM-A1B2C3).</li>
        <li>Kodni pastdagi maydonga kiriting yoki &quot;Testlar&quot; bo&apos;limidan testni tanlang.</li>
        <li>Testni boshlang: javoblaringiz avtomatik saqlanadi, natija yakunlagach ko&apos;rinadi.</li>
      </ol>
    </section>
  );
}

export default function StudentDashboard() {
  useDocumentTitle("O'quvchi paneli");
  const { user } = useAuth();
  const tests = useAsync((signal) => listStudentTests({ page_size: 3 }, { signal }), 'student-dash-tests');
  const results = useAsync((signal) => getMyResults({ page_size: RESULTS_LIMIT }, { signal }), 'student-dash-results');

  const attempts = results.data?.count ?? 0;
  const avg = results.data ? average(results.data.results ?? []) : undefined;
  const averageHint = results.data && attempts > RESULTS_LIMIT ? `so'nggi ${RESULTS_LIMIT} urinish` : undefined;
  const brandNew = Boolean(tests.data) && Boolean(results.data) && tests.data.count === 0 && attempts === 0;

  return (
    <div className="admin-page student-page">
      <PageHeader
        title="O'quvchi paneli"
        description={
          <>
            Xush kelibsiz, <strong>{fullName(user)}</strong>! Testlarni yeching va natijalaringizni kuzating.
          </>
        }
        actions={
          <Link to="/student/tests" className="btn btn--primary btn--md">
            <FiPlayCircle aria-hidden="true" />
            <span className="btn__label">Testlarni ko&apos;rish</span>
          </Link>
        }
      />

      <GradeNotice />
      <LanguageNotice />

      {brandNew && <Onboarding />}

      <section className="admin-section" aria-labelledby="sec-kpi">
        <h2 id="sec-kpi" className="sr-only">
          Ko&apos;rsatkichlar
        </h2>
        <div className="kpi-grid">
          <StatCard label="Mavjud testlar" value={tests.data?.count} icon={<FiClipboard />} loading={tests.loading && !tests.data} tone="info" />
          <StatCard label="Topshirilgan urinishlar" value={results.data ? attempts : undefined} icon={<FiActivity />} loading={results.loading && !results.data} />
          <StatCard
            label="O'rtacha natija"
            value={results.data ? (avg == null ? '—' : formatPercent(avg)) : undefined}
            hint={averageHint}
            icon={<FiPercent />}
            tone="success"
            loading={results.loading && !results.data}
          />
        </div>
      </section>

      <section className="card code-card" aria-labelledby="dash-code-title">
        <h2 id="dash-code-title">Kod bilan kirish</h2>
        <p className="code-card__lead">O&apos;qituvchi bergan test kodini kiriting.</p>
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
