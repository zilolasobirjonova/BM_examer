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
import { useI18n } from '../../i18n';
import OnboardingChecklist from './OnboardingChecklist';
import { STATUS_LABELS, STATUS_VARIANTS, formatPercent, fullName, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

function ChartSkeleton() {
  const { t } = useI18n();
  return (
    <div className="chart-card" role="status">
      <span className="sr-only">{t('teacher.dashboard.chartLoading')}</span>
      <Skeleton width={160} height={18} />
      <Skeleton height={190} style={{ marginTop: 16 }} radius="12px" />
    </div>
  );
}

function StatsSection({ stats }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = stats;
  const hasAttempts = (data?.attempts ?? 0) > 0;
  return (
    <section className="admin-section" aria-labelledby="sec-kpi" aria-busy={loading}>
      <h2 id="sec-kpi" className="admin-section__title">
        {t('teacher.dashboard.overall')}
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label={t('teacher.dashboard.kpi.totalTests')} value={data?.tests?.total} icon={<FiClipboard />} loading={loading} />
            <StatCard label={t('common.labels.status.draft')} value={data?.tests?.draft} icon={<FiEdit3 />} tone="warning" loading={loading} />
            <StatCard label={t('teacher.dashboard.kpi.activeTests')} value={data?.tests?.active} icon={<FiPlayCircle />} tone="success" loading={loading} />
            <StatCard label={t('common.labels.status.completed')} value={data?.tests?.completed} icon={<FiCheckCircle />} tone="info" loading={loading} />
            <StatCard label={t('teacher.common.attempts')} value={data?.attempts} hint={t('teacher.dashboard.kpi.attemptsHint')} icon={<FiActivity />} loading={loading} />
            <StatCard label={t('teacher.dashboard.kpi.students')} value={data?.students} hint={t('teacher.dashboard.kpi.studentsHint')} icon={<FiUsers />} loading={loading} />
            <StatCard
              label={t('teacher.dashboard.kpi.avg')}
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
                  title={t('teacher.dashboard.status.title')}
                  description={t('teacher.dashboard.status.desc')}
                  unit={t('teacher.dashboard.status.unit')}
                  emptyText={t('teacher.dashboard.status.empty')}
                  data={['draft', 'active', 'completed'].map((s) => ({ name: STATUS_LABELS[s], value: data.tests?.[s] ?? 0 }))}
                />
                <BarChartCard
                  title={t('teacher.dashboard.dist.title')}
                  description={t('teacher.dashboard.dist.desc')}
                  nameLabel={t('teacher.dashboard.dist.range')}
                  valueLabel={t('teacher.common.attempts')}
                  emptyText={t('teacher.dashboard.noAttempts')}
                  data={Object.entries(data.score_distribution || {}).map(([range, value]) => ({ name: `${range}%`, value }))}
                />
              </>
            )}
          </div>
          {!loading && data && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title={t('teacher.dashboard.perTest.title')}
                description={t('teacher.dashboard.perTest.desc')}
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel={t('common.test')}
                valueLabel={t('teacher.dashboard.avgPct')}
                color="var(--chart-1)"
                emptyText={t('teacher.dashboard.noAttempts')}
                hasData={(data.per_test || []).some((t) => t.attempts > 0)}
                data={(data.per_test || [])
                  .filter((t) => t.attempts > 0)
                  .map((t) => ({ id: t.id, name: t.title, value: t.avg_percentage, code: t.test_code, status: label(STATUS_LABELS, t.status), attempts: t.attempts }))}
                extraColumns={[
                  { key: 'code', header: t('teacher.common.code') },
                  { key: 'status', header: t('teacher.common.status') },
                  { key: 'attempts', header: t('teacher.common.attempts'), align: 'right' },
                ]}
              />
            </div>
          )}
          {!loading && data && (data.per_class || []).length > 0 && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title={t('teacher.dashboard.perClass.title')}
                description={t('teacher.dashboard.perClass.desc')}
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel={t('teacher.dashboard.perClass.name')}
                valueLabel={t('teacher.dashboard.avgPct')}
                color="var(--chart-2)"
                emptyText={t('teacher.dashboard.perClass.empty')}
                data={(data.per_class || []).map((c) => ({ id: c.id, name: c.name, value: Math.round(Number(c.avg_percentage) * 10) / 10, students: c.students, attempts: c.attempts }))}
                extraColumns={[
                  { key: 'students', header: t('teacher.dashboard.kpi.students'), align: 'right' },
                  { key: 'attempts', header: t('teacher.common.attempts'), align: 'right' },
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
  const { t } = useI18n();
  const { data, error, loading, reload } = recent;
  const rows = data?.results ?? [];
  const columns = [
    {
      key: 'title',
      header: t('teacher.common.name'),
      className: 'wrap',
      render: (row) => (
        <Link to={`/teacher/tests/${row.id}`} className="cell-title">
          {row.title}
        </Link>
      ),
    },
    {
      key: 'test_code',
      header: t('teacher.common.code'),
      render: (row) => (
        <span className="code-cell">
          <span className="cell-mono">{row.test_code}</span>
          <CopyButton text={row.test_code} size="sm" iconOnly ariaLabel={t('teacher.common.copyCodeAria', { code: row.test_code })} successMessage={t('teacher.common.codeCopied', { code: row.test_code })} />
        </span>
      ),
    },
    { key: 'status', header: t('teacher.common.status'), render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{label(STATUS_LABELS, row.status)}</Badge> },
    { key: 'questions_count', header: t('teacher.common.questions'), className: 'is-num', render: (row) => row.questions_count ?? 0 },
    { key: 'attempts_count', header: t('teacher.common.attempts'), className: 'is-num', render: (row) => row.attempts_count ?? 0 },
    {
      key: 'actions',
      header: t('teacher.common.actions'),
      hideHeader: true,
      render: (row) => (
        <div className="row-actions">
          <Link to={`/teacher/tests/${row.id}?tab=results`} className="btn btn--secondary btn--sm" aria-label={t('teacher.dashboard.recent.resultsAria', { title: row.title })}>
            <FiBarChart2 aria-hidden="true" />
            <span className="btn__label">{t('teacher.common.results')}</span>
          </Link>
        </div>
      ),
    },
  ];
  return (
    <section className="admin-section" aria-labelledby="sec-recent" aria-busy={loading}>
      <div className="section-head">
        <h2 id="sec-recent" className="admin-section__title">
          {t('teacher.dashboard.recent.title')}
        </h2>
        <Link to="/teacher/tests" className="section-head__link">
          {t('teacher.dashboard.recent.all')}
        </Link>
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <DataTable
          caption={t('teacher.dashboard.recent.caption')}
          columns={columns}
          rows={rows}
          loading={loading}
          skeletonRows={3}
          emptyContent={<EmptyState compact icon={<FiClipboard />} title={t('teacher.common.noTestsYet')} />}
        />
      )}
    </section>
  );
}

export default function TeacherDashboard() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('teacher.dashboard.title'));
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
        title={t('teacher.dashboard.title')}
        description={tx('teacher.dashboard.welcome', { name: <strong>{fullName(user)}</strong> })}
        actions={
          <div className="status-actions">
            <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
              <FiPlus aria-hidden="true" />
              <span className="btn__label">{t('teacher.common.newTest')}</span>
            </Link>
            <Link to="/teacher/classes" className="btn btn--secondary btn--md">
              <FiLayers aria-hidden="true" />
              <span className="btn__label">{t('teacher.dashboard.classes')}</span>
            </Link>
            <Link to="/teacher/banks" className="btn btn--secondary btn--md">
              <FiList aria-hidden="true" />
              <span className="btn__label">{t('teacher.dashboard.bank')}</span>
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
