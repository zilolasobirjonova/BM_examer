import {
  FiActivity,
  FiBarChart2,
  FiCheckCircle,
  FiClipboard,
  FiEdit3,
  FiPercent,
  FiPlayCircle,
  FiUserCheck,
  FiUserPlus,
  FiUserX,
  FiUsers,
} from 'react-icons/fi';
import { getUserStats } from '../../api/users';
import { getResultsStats } from '../../api/results';
import { BarChartCard, DonutChart } from '../../components/charts';
import { ErrorState, PageHeader, Skeleton, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { useI18n, useT } from '../../i18n';
import { ROLE_LABELS } from '../../utils/roles';
import { STATUS_LABELS, formatPercent, fullName } from '../../utils/labels';
import './Admin.css';

function ChartSkeleton() {
  const t = useT();
  return (
    <div className="chart-card" role="status">
      <span className="sr-only">{t('admin.dashboard.chartLoading')}</span>
      <Skeleton width={160} height={18} />
      <Skeleton height={190} style={{ marginTop: 16 }} radius="12px" />
    </div>
  );
}

function UsersSection() {
  const t = useT();
  const { data, error, loading, reload } = useAsync((signal) => getUserStats({ signal }), 'user-stats');

  return (
    <section className="admin-section" aria-labelledby="sec-users" aria-busy={loading}>
      <h2 id="sec-users" className="admin-section__title">
        {t('admin.dashboard.users.title')}
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label={t('admin.dashboard.users.total')} value={data?.total} icon={<FiUsers />} loading={loading} />
            <StatCard label={t('admin.dashboard.users.active')} value={data?.active} icon={<FiUserCheck />} tone="success" loading={loading} />
            <StatCard label={t('admin.dashboard.users.inactive')} value={data?.inactive} icon={<FiUserX />} tone="warning" loading={loading} />
            {data?.pending_teacher_requests > 0 && (
              <StatCard
                label={t('admin.dashboard.users.pending')}
                value={data.pending_teacher_requests}
                hint={t('admin.dashboard.users.pendingHint')}
                icon={<FiUserCheck />}
                tone="warning"
                attention
                to="/admin/users?teacher_request=pending"
              />
            )}
            <StatCard
              label={t('admin.dashboard.users.newUsers')}
              value={data?.new_last_30_days}
              hint={t('admin.dashboard.users.newHint')}
              icon={<FiUserPlus />}
              tone="info"
              loading={loading}
            />
          </div>
          <div className="chart-grid">
            {loading || !data ? (
              <ChartSkeleton />
            ) : (
              <DonutChart
                title={t('admin.dashboard.users.rolesTitle')}
                description={t('admin.dashboard.users.rolesDesc')}
                unit={t('admin.dashboard.unit')}
                emptyText={t('admin.dashboard.users.rolesEmpty')}
                data={['admin', 'teacher', 'student'].map((role) => ({ name: ROLE_LABELS[role], value: data.by_role?.[role] ?? 0 }))}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}

function ResultsSection() {
  const t = useT();
  const { data, error, loading, reload } = useAsync((signal) => getResultsStats({ signal }), 'results-stats');

  return (
    <section className="admin-section" aria-labelledby="sec-tests" aria-busy={loading}>
      <h2 id="sec-tests" className="admin-section__title">
        {t('admin.dashboard.results.title')}
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label={t('admin.dashboard.results.totalTests')} value={data?.tests?.total} icon={<FiClipboard />} loading={loading} />
            <StatCard label={t('admin.dashboard.results.draft')} value={data?.tests?.draft} icon={<FiEdit3 />} tone="warning" loading={loading} />
            <StatCard label={t('admin.dashboard.results.activeTests')} value={data?.tests?.active} icon={<FiPlayCircle />} tone="success" loading={loading} />
            <StatCard label={t('admin.dashboard.results.completed')} value={data?.tests?.completed} icon={<FiCheckCircle />} tone="info" loading={loading} />
            <StatCard
              label={t('admin.dashboard.results.attempts')}
              value={data?.attempts}
              hint={t('admin.dashboard.results.attemptsHint')}
              icon={<FiActivity />}
              loading={loading}
            />
            <StatCard label={t('admin.dashboard.results.students')} value={data?.students} icon={<FiUsers />} loading={loading} />
            <StatCard
              label={t('admin.dashboard.results.average')}
              value={data ? (data.attempts > 0 ? formatPercent(data.avg_percentage) : '—') : undefined}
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
                  title={t('admin.dashboard.results.statusTitle')}
                  description={t('admin.dashboard.results.statusDesc')}
                  unit={t('admin.dashboard.unit')}
                  emptyText={t('admin.dashboard.results.statusEmpty')}
                  data={['draft', 'active', 'completed'].map((s) => ({ name: STATUS_LABELS[s], value: data.tests?.[s] ?? 0 }))}
                />
                <BarChartCard
                  title={t('admin.dashboard.results.scoreTitle')}
                  description={t('admin.dashboard.results.scoreDesc')}
                  nameLabel={t('admin.dashboard.results.scoreRange')}
                  valueLabel={t('admin.dashboard.results.attempts')}
                  emptyText={t('admin.dashboard.results.scoreEmpty')}
                  data={Object.entries(data.score_distribution || {}).map(([range, value]) => ({ name: `${range}%`, value }))}
                />
              </>
            )}
          </div>
          {!loading && data && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title={t('admin.dashboard.results.perTestTitle')}
                description={t('admin.dashboard.results.perTestDesc')}
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel={t('admin.dashboard.results.perTestName')}
                valueLabel={t('admin.dashboard.results.perTestValue')}
                color="var(--chart-1)"
                emptyText={t('admin.dashboard.results.scoreEmpty')}
                hasData={(data.per_test || []).some((item) => item.attempts > 0)}
                data={(data.per_test || [])
                  .filter((item) => item.attempts > 0)
                  .map((item) => ({
                    id: item.id,
                    name: item.title,
                    value: item.avg_percentage,
                    code: item.test_code,
                    status: STATUS_LABELS[item.status] || item.status,
                    attempts: item.attempts,
                  }))}
                extraColumns={[
                  { key: 'code', header: t('admin.dashboard.results.colCode') },
                  { key: 'status', header: t('admin.dashboard.results.colStatus') },
                  { key: 'attempts', header: t('admin.dashboard.results.colAttempts'), align: 'right' },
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

export default function AdminDashboard() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('admin.dashboard.docTitle'));
  const { user } = useAuth();

  return (
    <div className="admin-page">
      <PageHeader
        title={t('admin.dashboard.title')}
        description={tx('admin.dashboard.welcome', { name: <strong>{fullName(user)}</strong> })}
      />
      <UsersSection />
      <ResultsSection />
      <p className="admin-note">
        <FiBarChart2 aria-hidden="true" /> {t('admin.dashboard.tableHint')}
      </p>
    </div>
  );
}
