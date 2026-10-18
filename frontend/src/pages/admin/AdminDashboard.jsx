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
import { ROLE_LABELS } from '../../utils/roles';
import { STATUS_LABELS, formatPercent, fullName } from '../../utils/labels';
import './Admin.css';

function ChartSkeleton() {
  return (
    <div className="chart-card" role="status">
      <span className="sr-only">Grafik yuklanmoqda…</span>
      <Skeleton width={160} height={18} />
      <Skeleton height={190} style={{ marginTop: 16 }} radius="12px" />
    </div>
  );
}

function UsersSection() {
  const { data, error, loading, reload } = useAsync((signal) => getUserStats({ signal }), 'user-stats');

  return (
    <section className="admin-section" aria-labelledby="sec-users" aria-busy={loading}>
      <h2 id="sec-users" className="admin-section__title">
        Foydalanuvchilar
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label="Jami foydalanuvchilar" value={data?.total} icon={<FiUsers />} loading={loading} />
            <StatCard label="Faol" value={data?.active} icon={<FiUserCheck />} tone="success" loading={loading} />
            <StatCard label="Nofaol" value={data?.inactive} icon={<FiUserX />} tone="warning" loading={loading} />
            {data?.pending_teacher_requests > 0 && (
              <StatCard
                label="Kutilayotgan o'qituvchi so'rovlari"
                value={data.pending_teacher_requests}
                hint="Ko'rib chiqish uchun bosing"
                icon={<FiUserCheck />}
                tone="warning"
                attention
                to="/admin/users?teacher_request=pending"
              />
            )}
            <StatCard
              label="Yangi foydalanuvchilar"
              value={data?.new_last_30_days}
              hint="so'nggi 30 kun"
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
                title="Rollar taqsimoti"
                description="Foydalanuvchilar rollar bo'yicha"
                unit="ta"
                emptyText="Hozircha foydalanuvchilar yo'q"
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
  const { data, error, loading, reload } = useAsync((signal) => getResultsStats({ signal }), 'results-stats');

  return (
    <section className="admin-section" aria-labelledby="sec-tests" aria-busy={loading}>
      <h2 id="sec-tests" className="admin-section__title">
        Testlar va natijalar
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
            <StatCard label="Ishtirokchi o'quvchilar" value={data?.students} icon={<FiUsers />} loading={loading} />
            <StatCard
              label="O'rtacha natija"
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
                description="Oxirgi 50 ta test (foizda)"
                layout="horizontal-bars"
                unit="%"
                max={100}
                nameLabel="Test"
                valueLabel="O'rtacha, %"
                color="var(--chart-2)"
                emptyText="Hali tugallangan urinishlar yo'q"
                hasData={(data.per_test || []).some((t) => t.attempts > 0)}
                data={(data.per_test || []).filter((t) => t.attempts > 0).map((t) => ({ id: t.id, name: t.title, value: t.avg_percentage, code: t.test_code, status: STATUS_LABELS[t.status] || t.status, attempts: t.attempts }))}
                extraColumns={[
                  { key: 'code', header: 'Kod' },
                  { key: 'status', header: 'Holati' },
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

export default function AdminDashboard() {
  useDocumentTitle('Admin panel');
  const { user } = useAuth();

  return (
    <div className="admin-page">
      <PageHeader
        title="Admin panel"
        description={
          <>
            Xush kelibsiz, <strong>{fullName(user)}</strong>! Tizim holati va statistikasi.
          </>
        }
      />
      <UsersSection />
      <ResultsSection />
      <p className="admin-note">
        <FiBarChart2 aria-hidden="true" /> Har bir grafikni &quot;Jadval ko&apos;rinishi&quot; tugmasi orqali jadval sifatida ko&apos;rish mumkin.
      </p>
    </div>
  );
}
