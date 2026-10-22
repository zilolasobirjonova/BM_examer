import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiActivity, FiAlertTriangle, FiAward, FiDownload, FiEyeOff, FiFileText, FiGrid, FiInbox, FiMonitor, FiPercent, FiTrendingDown, FiTrendingUp, FiUsers } from 'react-icons/fi';
import { StudentGradeBadge } from '../../components/grades/GradeBadge';
import { StudentLevelBadge } from '../../components/language/LanguageBadge';
import { userLevelFor } from '../../utils/languageLevels';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import { DEVICE_SIGNAL_NOTE } from '../../utils/deviceSignal';
import { downloadFile } from '../../api/download';
import { listClasses } from '../../api/classes';
import { getTestResults, resultsExportUrl } from '../../api/results';
import { BarChartCard } from '../../components/charts';
import { Badge, Button, CopyButton, DataTable, EmptyState, ErrorState, Pagination, PercentBar, SearchInput, Select, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useUrlFilters from '../../hooks/useUrlFilters';
import { formatDate, formatDuration } from '../../utils/formatDate';
import { submitReasonInfo } from '../../utils/grades';
import { DISTRIBUTION_LIMIT, exportErrorMessage, percentOrDash, scoreDistribution } from '../../utils/results';
import { formatPoints } from '../../utils/formatScore';
import '../../components/classes/Classes.css';
import './Teacher5b.css';

const DEFAULT_FILTERS = { search: '', ordering: '', class: '', page: 1, pageSize: 20 };

// Faqat shu sinflar a'zolari natijalari (backend: ?class=<id>; begona/noto'g'ri sinf — 400 invalid_class).
function ByClass({ rows }) {
  const fmt = (v) => `${Math.round(Number(v) * 10) / 10}`;
  if (rows.length >= 2) {
    return (
      <div className="chart-grid chart-grid--wide">
        <BarChartCard
          title="Sinflar bo'yicha o'rtacha natija"
          description="Faqat urinishi bor sinflar (sinf filtriga bog'liq emas)"
          layout="horizontal-bars"
          unit="%"
          max={100}
          nameLabel="Sinf"
          valueLabel="O'rtacha, %"
          color="var(--chart-2)"
          emptyText="Sinflar bo'yicha natija yo'q"
          data={rows.map((r) => ({ id: r.class_id, name: r.name, value: Number(fmt(r.avg_percentage)), students: r.students, attempts: r.attempts, max: `${fmt(r.max_percentage)}%` }))}
          extraColumns={[
            { key: 'students', header: "O'quvchilar", align: 'right' },
            { key: 'attempts', header: 'Urinishlar', align: 'right' },
            { key: 'max', header: 'Eng yuqori', align: 'right' },
          ]}
        />
      </div>
    );
  }
  return (
    <DataTable
      caption="Sinf bo'yicha natija"
      columns={[
        { key: 'name', header: 'Sinf', className: 'wrap', render: (r) => <span className="cell-title cell-wrap">{r.name}</span> },
        { key: 'students', header: "O'quvchilar", className: 'is-num' },
        { key: 'attempts', header: 'Urinishlar', className: 'is-num' },
        { key: 'avg_percentage', header: "O'rtacha", className: 'is-num', render: (r) => `${fmt(r.avg_percentage)}%` },
        { key: 'max_percentage', header: 'Eng yuqori', className: 'is-num', render: (r) => `${fmt(r.max_percentage)}%` },
      ]}
      rows={rows}
      getRowKey={(r) => r.class_id}
    />
  );
}

/**
 * "Natijalar" tabi: summary kartalar, ball taqsimoti, PDF/Excel eksport, reyting jadvali.
 * Filtrlar URL'da (`?tab=results&search=&ordering=&page=&page_size=`). Taqsimot grafigi: urinishlar <= 200 bo'lsa
 * bitta page_size=200 so'rov bilan olib mijozda guruhlanadi, aks holda yashiriladi (sababi aytiladi).
 */
export default function ResultsTab({ test }) {
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [exporting, setExporting] = useState(null);

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering, class: filters.class || undefined };

  const classesState = useAsync((signal) => listClasses({ page_size: 200, ordering: 'name' }, { signal }), 'results-class-options');
  const classOptions = useMemo(() => {
    const list = (classesState.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
    if (filters.class && !list.some((o) => o.value === filters.class)) list.push({ value: filters.class, label: `Sinf #${filters.class}` });
    return [{ value: '', label: 'Hamma sinflar' }, ...list];
  }, [classesState.data, filters.class]);
  const { data, error, loading, reload } = useAsync((signal) => getTestResults(test.id, params, { signal }), JSON.stringify([test.id, params]));

  const summary = data?.summary;
  const attemptsTotal = summary?.attempts ?? 0;
  const chartEligible = attemptsTotal > 0 && attemptsTotal <= DISTRIBUTION_LIMIT;
  const dist = useAsync(
    (signal) => (chartEligible ? getTestResults(test.id, { page_size: DISTRIBUTION_LIMIT, class: filters.class || undefined }, { signal }) : Promise.resolve(null)),
    `dist:${test.id}:${chartEligible}:${attemptsTotal}:${filters.class}`,
  );
  const distData = useMemo(() => (dist.data ? scoreDistribution(dist.data.results) : null), [dist.data]);

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasSearch = Boolean(filters.search);
  const noAttempts = Boolean(data) && attemptsTotal === 0 && !filters.class;
  const byClass = data?.by_class ?? [];
  const invalidClass = error?.code === 'invalid_class';

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const runExport = async (format) => {
    if (exporting) return;
    setExporting(format);
    try {
      const name = await downloadFile(resultsExportUrl(test.id), { params: { format, class: filters.class || undefined }, fallbackName: `${test.test_code}_results.${format}` });
      toast.success(`Fayl yuklab olindi: ${name}`);
    } catch (err) {
      toast.error(`Eksport bajarilmadi: ${exportErrorMessage(err)}`);
    } finally {
      setExporting(null);
    }
  };

  const maxScore = summary?.max_score;
  const columns = [
    { key: 'rank', header: '#', className: 'is-num', render: (a) => <span className="rank-cell">{a.rank}</span> },
    {
      key: 'student',
      header: "O'quvchi",
      className: 'wrap',
      render: (a) => (
        <span className="result-student">
          <Link to={`/teacher/tests/${test.id}/attempts/${a.id}`} className="cell-title" aria-label={`${a.student.full_name} (@${a.student.username}), ${a.attempt_number}-urinish tafsiloti`}>
            {a.student.full_name}
          </Link>
          <span className="cell-sub">@{a.student.username}</span>
          <StudentGradeBadge level={a.student.grade_level} />
          {test.language && <StudentLevelBadge level={userLevelFor(a.student, test.language)} />}
        </span>
      ),
    },
    { key: 'attempt_number', header: 'Urinish', sortable: true, className: 'is-num', render: (a) => `${a.attempt_number}-urinish` },
    { key: 'score', header: 'Ball', sortable: true, className: 'is-num', render: (a) => `${formatPoints(a.score)} / ${formatPoints(a.max_score ?? maxScore)}` },
    { key: 'percentage', header: 'Natija', sortable: true, render: (a) => <PercentBar value={a.percentage} /> },
    { key: 'correct_answers', header: "To'g'ri / jami", className: 'is-num', render: (a) => `${a.correct_answers} / ${a.total_questions}` },
    { key: 'duration', header: 'Davomiyligi', sortable: true, className: 'is-num', render: (a) => (a.duration_seconds == null ? '—' : formatDuration(a.duration_seconds)) },
    {
      key: 'tab_switches',
      header: 'Tab almashtirish',
      className: 'is-num',
      render: (a) =>
        a.tab_switches > 0 ? (
          <Badge variant="warning">
            <FiAlertTriangle aria-hidden="true" /> {a.tab_switches} marta
          </Badge>
        ) : (
          '0'
        ),
    },
    { key: 'submit_reason', header: 'Yakunlanishi', className: 'wrap', render: (a) => (submitReasonInfo(a.submit_reason) ? <SubmitReasonBadge reason={a.submit_reason} /> : '—') },
    { key: 'device_switches', header: 'Qurilma almashtirish', className: 'is-num', render: (a) => <DeviceSwitches value={a.device_switches} /> },
    { key: 'finished_at', header: 'Tugagan vaqt', sortable: true, render: (a) => formatDate(a.finished_at, { withTime: true }) },
  ];

  return (
    <section className="admin-section" aria-label="Natijalar" aria-busy={loading}>
      {error ? (
        invalidClass ? (
          <ErrorState title="Sinf filtri yaroqsiz" message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ class: '' })} retryLabel="Filtrni tozalash" />
        ) : (
          <ErrorState message={error.status === 404 && filters.page <= 1 ? 'Natijalar topilmadi.' : error.message} onRetry={handleRetry} />
        )
      ) : (
        <>
          <div className="kpi-grid results-summary">
            <StatCard label="Urinishlar" value={summary?.attempts} hint="tugallangan" icon={<FiActivity />} loading={!summary} />
            <StatCard label="O'quvchilar" value={summary?.students} icon={<FiUsers />} tone="success" loading={!summary} />
            <StatCard label="O'rtacha natija" value={summary ? percentOrDash(summary.avg_percentage, attemptsTotal) : undefined} icon={<FiPercent />} tone="info" loading={!summary} />
            <StatCard label="Eng yuqori" value={summary ? percentOrDash(summary.max_percentage, attemptsTotal) : undefined} icon={<FiTrendingUp />} tone="success" loading={!summary} />
            <StatCard label="Eng past" value={summary ? percentOrDash(summary.min_percentage, attemptsTotal) : undefined} icon={<FiTrendingDown />} tone="warning" loading={!summary} />
          </div>

          {summary && attemptsTotal > DISTRIBUTION_LIMIT && (
            <p className="results-note" role="note">
              <FiEyeOff aria-hidden="true" />
              <span>Ball taqsimoti grafigi yashirilgan: urinishlar soni {DISTRIBUTION_LIMIT} tadan ortiq ({attemptsTotal} ta). Jadval va eksport to&apos;liq ishlaydi.</span>
            </p>
          )}
          {distData && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title="Ball taqsimoti"
                description="Shu test urinishlari natija oralig'i bo'yicha"
                nameLabel="Oraliq"
                valueLabel="Urinishlar"
                emptyText="Hali tugallangan urinishlar yo'q"
                data={distData}
              />
            </div>
          )}

          {byClass.length > 0 && (
            <section className="results-by-class" aria-label="Sinflar bo'yicha natijalar">
              <ByClass rows={byClass} />
            </section>
          )}

          {noAttempts && !hasSearch ? (
            <div className="card">
              <EmptyState
                icon={<FiInbox />}
                title="Hali hech kim yechmagan"
                description={
                  test.status === 'draft'
                    ? "Test hali qoralama. Savollar qo'shib faollashtiring, so'ng kodni o'quvchilarga bering:"
                    : "O'quvchilar testni shu kod bilan topadi. Kodni ulashing:"
                }
                action={
                  <span className="empty-code">
                    <code>{test.test_code}</code>
                    <CopyButton text={test.test_code} successMessage="Test kodi nusxalandi" ariaLabel={`Test kodini nusxalash: ${test.test_code}`} />
                  </span>
                }
              />
            </div>
          ) : (
            <>
              <div className="results-toolbar">
                <div className="toolbar">
                  {(classOptions.length > 1 || filters.class) && (
                    <Select label="Sinf bo'yicha" hideLabel value={filters.class} onChange={(cls) => update({ class: cls })} options={classOptions} />
                  )}
                  <SearchInput label="O'quvchini qidirish" placeholder="Login yoki ism…" value={filters.search} onChange={(search) => update({ search })} />
                </div>
                <div className="results-export" role="group" aria-label="Natijalarni eksport qilish">
                  <Button variant="secondary" icon={<FiFileText aria-hidden="true" />} onClick={() => runExport('pdf')} loading={exporting === 'pdf'} disabled={Boolean(exporting) && exporting !== 'pdf'} aria-label="PDF yuklab olish">
                    PDF
                  </Button>
                  <Button variant="secondary" icon={<FiGrid aria-hidden="true" />} onClick={() => runExport('xlsx')} loading={exporting === 'xlsx'} disabled={Boolean(exporting) && exporting !== 'xlsx'} aria-label="Excel yuklab olish">
                    Excel
                  </Button>
                </div>
              </div>
              <DataTable
                caption="Test natijalari reytingi"
                columns={columns}
                rows={rows}
                loading={loading}
                ordering={filters.ordering}
                onOrderingChange={(ordering) => update({ ordering })}
                emptyContent={
                  <EmptyState
                    compact
                    icon={<FiAward />}
                    title={hasSearch ? 'Hech narsa topilmadi' : "Natijalar yo'q"}
                    description={hasSearch ? "Qidiruvni o'zgartirib ko'ring." : undefined}
                  />
                }
              />
              <Pagination
                page={filters.page}
                pageSize={filters.pageSize}
                count={count}
                disabled={loading}
                onPageChange={(page) => update({ page })}
                onPageSizeChange={(pageSize) => update({ pageSize })}
                pageSizeOptions={[10, 20, 50, 100]}
                label="Natijalar sahifalash"
              />
              <p className="admin-note">
                <FiDownload aria-hidden="true" /> Eksport butun reytingni (qidiruvdan qat&apos;i nazar){filters.class ? ' tanlangan sinf filtri bilan' : ''} yuklaydi. Reyting: foiz kamayish, so&apos;ng tezroq tugatgan.
              </p>
              <p className="admin-note" role="note">
                <FiMonitor aria-hidden="true" /> {DEVICE_SIGNAL_NOTE}
              </p>
              {filters.class && (
                <p className="admin-note" role="note">
                  O&apos;rin (#) butun reyting bo&apos;yicha hisoblanadi: sinf filtri tanlanganda ham o&apos;zgarmaydi, shuning uchun raqamlar ketma-ket bo&apos;lmasligi mumkin.
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
