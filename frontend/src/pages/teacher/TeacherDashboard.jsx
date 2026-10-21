import { Link } from 'react-router-dom';
import { FiActivity, FiBarChart2, FiCheckCircle, FiClipboard, FiEdit3, FiList, FiPercent, FiPlayCircle, FiPlus, FiUsers, FiLayers } from 'react-icons/fi';
import { getResultsStats } from '../../api/results';
import { listClasses } from '../../api/classes';
import { listTests } from '../../api/tests';
import { BarChartCard, DonutChart } from '../../components/charts';
import { Badge, CopyButton, DataTable, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import OnboardingChecklist from './OnboardingChecklist';
import { STATUS_LABELS, STATUS_VARIANTS, formatPercent, fullName, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

function ChartSkeleton() {
  return (
    <div className="chart-card" role="status">
      <span className="sr-only">Grafik yuklanmoqda…</span>
      <Skeleton width={160} height={18} />
      <Skeleton height={190} style={{ marginTop: 16 }} radius="12px" />
    </div>
  );
}

function StatsSection({ stats }) {
  const { data, error, loading, reload } = stats;
  const hasAttempts = (data?.attempts ?? 0) > 0;
  return (
    <section className="admin-section" aria-labelledby="sec-kpi" aria-busy={loading}>
      <h2 id="sec-kpi" className="admin-section__title">
        Umumiy ko&apos;rsatkichlar
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label="Jami testlar" value={data?.tests?.total} icon={<FiClipboard />} loading={loading} />
            <StatCard label="Qoralama" value={data?.tests?.draft} icon={<FiEdit3 />} tone="warning" loading={loading} />
            <StatCard label="Faol testlar" value={data?.tests?.active} icon={<FiPlayCircle />} tone="success" loading={loading} />
            <StatCard label="Yakunlangan" value={data?.tests?.completed} icon={<FiCheckCircle />} tone="info" loading={loading} />
            <StatCard label="Urinishlar" value={data?.attempts} hint="tugallangan" icon={<FiActivity />} loading={loading} />
            <StatCard label="O'quvchilar" value={data?.students} hint="ishtirok etgan" icon={<FiUsers />} loading={loading} />
            <StatCard
              label="O'rtacha natija"
              value={data ? (hasAttempts ? formatPercent(data.avg_percentage) : '—') : undefined}
              icon={<FiPercent />}
              tone="info"
              loading={loading}
            />
          </div>
          <div className="chart-grid">
            {loading || !data ? (
              <>
                <ChartSkeleton />
                <ChartSkeleton />
              </>
            ) : (
              <>
                <DonutChart
                  title="Testlar holati"
                  description="Qoralama, faol va yakunlangan testlar"
                  unit="ta"
                  emptyText="Hozircha testlar yo'q"
                  data={['draft', 'active', 'completed'].map((s) => ({ name: STATUS_LABELS[s], value: data.tests?.[s] ?? 0 }))}
                />
                <BarChartCard
                  title="Ball taqsimoti"
                  description="Urinishlar natija oralig'i bo'yicha"
                  nameLabel="Oraliq"
                  valueLabel="Urinishlar"
                  emptyText="Hali tugallangan urinishlar yo'q"
                  data={Object.entries(data.score_distribution || {}).map(([range, value]) => ({ name: `${range}%`, value }))}
                />
              </>
            )}
          </div>
          {!loading && data && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title="Testlar bo'yicha o'rtacha natija"
                description="Urinishi bor testlar (oxirgi 50 ta test ichidan, foizda)"
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel="Test"
                valueLabel="O'rtacha, %"
                color="var(--chart-2)"
                emptyText="Hali tugallangan urinishlar yo'q"
                hasData={(data.per_test || []).some((t) => t.attempts > 0)}
                data={(data.per_test || [])
                  .filter((t) => t.attempts > 0)
                  .map((t) => ({ id: t.id, name: t.title, value: t.avg_percentage, code: t.test_code, status: label(STATUS_LABELS, t.status), attempts: t.attempts }))}
                extraColumns={[
                  { key: 'code', header: 'Kod' },
                  { key: 'status', header: 'Holati' },
                  { key: 'attempts', header: 'Urinishlar', align: 'right' },
                ]}
              />
            </div>
          )}
          {!loading && data && (data.per_class || []).length > 0 && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title="Sinflar bo'yicha o'rtacha"
                description="Urinishi bor sinflar (oxirgi 50 ta sinf ichidan, foizda)"
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel="Sinf"
                valueLabel="O'rtacha, %"
                color="var(--chart-3)"
                emptyText="Sinflar bo'yicha natija yo'q"
                data={(data.per_class || []).map((c) => ({ id: c.id, name: c.name, value: Math.round(Number(c.avg_percentage) * 10) / 10, students: c.students, attempts: c.attempts }))}
                extraColumns={[
                  { key: 'students', header: "O'quvchilar", align: 'right' },
                  { key: 'attempts', header: 'Urinishlar', align: 'right' },
                ]}
              />
            </div>
          )}
          {loading && (
            <div className="chart-grid chart-grid--wide">
              <ChartSkeleton />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function RecentTests({ recent }) {
  const { data, error, loading, reload } = recent;
  const rows = data?.results ?? [];
  const columns = [
    {
      key: 'title',
      header: 'Nomi',
      className: 'wrap',
      render: (t) => (
        <Link to={`/teacher/tests/${t.id}`} className="cell-title">
          {t.title}
        </Link>
      ),
    },
    {
      key: 'test_code',
      header: 'Kod',
      render: (t) => (
        <span className="code-cell">
          <span className="cell-mono">{t.test_code}</span>
          <CopyButton text={t.test_code} size="sm" iconOnly ariaLabel={`Test kodini nusxalash: ${t.test_code}`} successMessage={`Test kodi nusxalandi: ${t.test_code}`} />
        </span>
      ),
    },
    { key: 'status', header: 'Holati', render: (t) => <Badge variant={STATUS_VARIANTS[t.status]}>{label(STATUS_LABELS, t.status)}</Badge> },
    { key: 'questions_count', header: 'Savollar', className: 'is-num', render: (t) => t.questions_count ?? 0 },
    { key: 'attempts_count', header: 'Urinishlar', className: 'is-num', render: (t) => t.attempts_count ?? 0 },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (t) => (
        <div className="row-actions">
          <Link to={`/teacher/tests/${t.id}?tab=results`} className="btn btn--secondary btn--sm" aria-label={`Natijalar: ${t.title}`}>
            <FiBarChart2 aria-hidden="true" />
            <span className="btn__label">Natijalar</span>
          </Link>
        </div>
      ),
    },
  ];
  return (
    <section className="admin-section" aria-labelledby="sec-recent" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-recent" className="admin-section__title">
          So&apos;nggi testlar
        </h2>
        <Link to="/teacher/tests" className="section-head__link">
          Hammasi
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <DataTable
          caption="Oxirgi yaratilgan testlar jadvali"
          columns={columns}
          rows={rows}
          loading={loading}
          skeletonRows={3}
          emptyContent={<EmptyState compact icon={<FiClipboard />} title="Hali test yaratmagansiz" />}
        />
      )}
    </section>
  );
}

export default function TeacherDashboard() {
  useDocumentTitle("O'qituvchi paneli");
  const { user } = useAuth();
  const stats = useAsync((signal) => getResultsStats({ signal }), 'teacher-stats');
  const recent = useAsync((signal) => listTests({ page_size: 5, ordering: '-created_at' }, { signal }), 'teacher-recent');
  // Boshlash ro'yxati uchun faqat sinflar ro'yxati qo'shimcha so'raladi (xato bo'lsa — sinflar yo'q deb hisoblanadi).
  const classes = useAsync((signal) => listClasses({ page_size: 200 }, { signal }), 'teacher-onboard-classes');
  const empty = Boolean(stats.data) && stats.data.tests?.total === 0;
  const checklistReady = Boolean(stats.data) && !classes.loading;

  return (
    <div className="admin-page">
      <PageHeader
        title="O'qituvchi paneli"
        description={
          <>
            Xush kelibsiz, <strong>{fullName(user)}</strong>! Testlaringiz va o&apos;quvchilar natijalari.
          </>
        }
        actions={
          <div className="status-actions">
            <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
              <FiPlus aria-hidden="true" />
              <span className="btn__label">Yangi test</span>
            </Link>
            <Link to="/teacher/classes" className="btn btn--secondary btn--md">
              <FiLayers aria-hidden="true" />
              <span className="btn__label">Sinflar</span>
            </Link>
            <Link to="/teacher/banks" className="btn btn--secondary btn--md">
              <FiList aria-hidden="true" />
              <span className="btn__label">Savol banki</span>
            </Link>
          </div>
        }
      />
      {checklistReady && <OnboardingChecklist userId={user?.id} classes={classes.data} tests={stats.data.tests} fresh={empty} />}
      {empty ? null : (
        <>
          <StatsSection stats={stats} />
          <RecentTests recent={recent} />
        </>
      )}
    </div>
  );
}
