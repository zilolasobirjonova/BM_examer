import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiActivity, FiAlertTriangle, FiAward, FiDownload, FiEyeOff, FiFileText, FiGrid, FiInbox, FiMonitor, FiPercent, FiTrendingDown, FiTrendingUp, FiUsers } from 'react-icons/fi';
import { StudentGradeBadge } from '../../components/grades/GradeBadge';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import { deviceSignalNote } from '../../utils/deviceSignal';
import { downloadFile } from '../../api/download';
import { listClasses } from '../../api/classes';
import { getTestResults, resultsExportUrl } from '../../api/results';
import { BarChartCard } from '../../components/charts';
import { Badge, Button, CopyButton, DataTable, EmptyState, ErrorState, Pagination, PercentBar, SearchInput, Select, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useI18n } from '../../i18n';
import { formatDate, formatDuration } from '../../utils/formatDate';
import { submitReasonInfo } from '../../utils/grades';
import { DISTRIBUTION_LIMIT, exportErrorMessage, percentOrDash, scoreDistribution } from '../../utils/results';
import { formatPoints } from '../../utils/formatScore';
import '../../components/classes/Classes.css';
import './Teacher5b.css';

const DEFAULT_FILTERS = { search: '', ordering: '', class: '', page: 1, pageSize: 20 };

// Faqat shu sinflar a'zolari natijalari (backend: ?class=<id>; begona/noto'g'ri sinf — 400 invalid_class).
function ByClass({ rows }) {
  const { t } = useI18n();
  const fmt = (v) => `${Math.round(Number(v) * 10) / 10}`;
  if (rows.length >= 2) {
    return (
      <div className="chart-grid chart-grid--wide">
        <BarChartCard
          title={t('teacher.results.byClassTitle')}
          description={t('teacher.results.byClassDesc')}
          layout="horizontal-bars"
          unit="%"
          max={100}
          nameLabel={t('teacher.dashboard.perClass.name')}
          valueLabel={t('teacher.dashboard.avgPct')}
          color="var(--chart-2)"
          emptyText={t('teacher.dashboard.perClass.empty')}
          data={rows.map((r) => ({ id: r.class_id, name: r.name, value: Number(fmt(r.avg_percentage)), students: r.students, attempts: r.attempts, max: `${fmt(r.max_percentage)}%` }))}
          extraColumns={[
            { key: 'students', header: t('teacher.dashboard.kpi.students'), align: 'right' },
            { key: 'attempts', header: t('teacher.common.attempts'), align: 'right' },
            { key: 'max', header: t('teacher.results.highest'), align: 'right' },
          ]}
        />
      </div>
    );
  }
  return (
    <DataTable
      caption={t('teacher.results.byClassCaption')}
      columns={[
        { key: 'name', header: t('teacher.dashboard.perClass.name'), className: 'wrap', render: (r) => <span className="cell-title cell-wrap">{r.name}</span> },
        { key: 'students', header: t('teacher.dashboard.kpi.students'), className: 'is-num' },
        { key: 'attempts', header: t('teacher.common.attempts'), className: 'is-num' },
        { key: 'avg_percentage', header: t('teacher.results.average'), className: 'is-num', render: (r) => `${fmt(r.avg_percentage)}%` },
        { key: 'max_percentage', header: t('teacher.results.highest'), className: 'is-num', render: (r) => `${fmt(r.max_percentage)}%` },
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
  const { t } = useI18n();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [exporting, setExporting] = useState(null);

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering, class: filters.class || undefined };

  const classesState = useAsync((signal) => listClasses({ page_size: 200, ordering: 'name' }, { signal }), 'results-class-options');
  const classOptions = useMemo(() => {
    const list = (classesState.data?.results ?? []).filter((c) => c.can_edit !== false).map((c) => ({ value: String(c.id), label: c.name }));
    if (filters.class && !list.some((o) => o.value === filters.class)) list.push({ value: filters.class, label: t('teacher.results.classFallback', { id: filters.class }) });
    return [{ value: '', label: t('teacher.results.allClasses') }, ...list];
  }, [classesState.data, filters.class, t]);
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
      toast.success(t('teacher.export.downloaded', { name }));
    } catch (err) {
      toast.error(t('teacher.export.failed', { error: exportErrorMessage(err) }));
    } finally {
      setExporting(null);
    }
  };

  const maxScore = summary?.max_score;
  const columns = [
    { key: 'rank', header: '#', className: 'is-num', render: (a) => <span className="rank-cell">{a.rank}</span> },
    {
      key: 'student',
      header: t('teacher.results.student'),
      className: 'wrap',
      render: (a) => (
        <span className="result-student">
          <Link to={`/teacher/tests/${test.id}/attempts/${a.id}`} className="cell-title" aria-label={t('teacher.results.detailAria', { name: a.student.full_name, username: a.student.username, n: a.attempt_number })}>
            {a.student.full_name}
          </Link>
          <span className="cell-sub">@{a.student.username}</span>
          <StudentGradeBadge level={a.student.grade_level} />
        </span>
      ),
    },
    { key: 'attempt_number', header: t('teacher.results.attempt'), sortable: true, className: 'is-num', render: (a) => t('results.attemptNo', { n: a.attempt_number }) },
    { key: 'score', header: t('teacher.results.score'), sortable: true, className: 'is-num', render: (a) => `${formatPoints(a.score)} / ${formatPoints(a.max_score ?? maxScore)}` },
    { key: 'percentage', header: t('teacher.results.result'), sortable: true, render: (a) => <PercentBar value={a.percentage} /> },
    { key: 'correct_answers', header: t('teacher.results.correctTotal'), className: 'is-num', render: (a) => `${a.correct_answers} / ${a.total_questions}` },
    { key: 'duration', header: t('teacher.tests.colDuration'), sortable: true, className: 'is-num', render: (a) => (a.duration_seconds == null ? '—' : formatDuration(a.duration_seconds)) },
    {
      key: 'tab_switches',
      header: t('teacher.results.tabSwitches'),
      className: 'is-num',
      render: (a) =>
        a.tab_switches > 0 ? (
          <Badge variant="warning">
            <FiAlertTriangle aria-hidden="true" /> {t('teacher.common.times', { count: a.tab_switches })}
          </Badge>
        ) : (
          '0'
        ),
    },
    { key: 'submit_reason', header: t('teacher.results.submitReason'), className: 'wrap', render: (a) => (submitReasonInfo(a.submit_reason) ? <SubmitReasonBadge reason={a.submit_reason} /> : '—') },
    { key: 'device_switches', header: t('teacher.results.deviceSwitches'), className: 'is-num', render: (a) => <DeviceSwitches value={a.device_switches} /> },
    { key: 'finished_at', header: t('teacher.results.finishedAt'), sortable: true, render: (a) => formatDate(a.finished_at, { withTime: true }) },
  ];

  return (
    <section className="admin-section" aria-label={t('teacher.common.results')} aria-busy={loading}>
      {error ? (
        invalidClass ? (
          <ErrorState title={t('teacher.results.invalidClass')} message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ class: '' })} retryLabel={t('teacher.results.clearFilter')} />
        ) : (
          <ErrorState message={error.status === 404 && filters.page <= 1 ? t('teacher.results.notFound') : error.message} onRetry={handleRetry} />
        )
      ) : (
        <>
          <div className="kpi-grid results-summary">
            <StatCard label={t('teacher.common.attempts')} value={summary?.attempts} hint={t('teacher.dashboard.kpi.attemptsHint')} icon={<FiActivity />} loading={!summary} />
            <StatCard label={t('teacher.dashboard.kpi.students')} value={summary?.students} icon={<FiUsers />} tone="success" loading={!summary} />
            <StatCard label={t('teacher.dashboard.kpi.avg')} value={summary ? percentOrDash(summary.avg_percentage, attemptsTotal) : undefined} icon={<FiPercent />} tone="info" loading={!summary} />
            <StatCard label={t('teacher.results.highest')} value={summary ? percentOrDash(summary.max_percentage, attemptsTotal) : undefined} icon={<FiTrendingUp />} tone="success" loading={!summary} />
            <StatCard label={t('teacher.results.lowest')} value={summary ? percentOrDash(summary.min_percentage, attemptsTotal) : undefined} icon={<FiTrendingDown />} tone="warning" loading={!summary} />
          </div>

          {summary && attemptsTotal > DISTRIBUTION_LIMIT && (
            <p className="results-note" role="note">
              <FiEyeOff aria-hidden="true" />
              <span>{t('teacher.results.chartHidden', { limit: DISTRIBUTION_LIMIT, total: attemptsTotal })}</span>
            </p>
          )}
          {distData && (
            <div className="chart-grid chart-grid--wide">
              <BarChartCard
                title={t('teacher.dashboard.dist.title')}
                description={t('teacher.results.distDesc')}
                nameLabel={t('teacher.dashboard.dist.range')}
                valueLabel={t('teacher.common.attempts')}
                emptyText={t('teacher.dashboard.noAttempts')}
                data={distData}
              />
            </div>
          )}

          {byClass.length > 0 && (
            <section className="results-by-class" aria-label={t('teacher.results.byClassSection')}>
              <ByClass rows={byClass} />
            </section>
          )}

          {noAttempts && !hasSearch ? (
            <div className="card">
              <EmptyState
                icon={<FiInbox />}
                title={t('teacher.results.nobody')}
                description={
                  test.status === 'draft'
                    ? t('teacher.results.nobodyDraft')
                    : test.status === 'completed'
                    ? t('teacher.results.nobodyCompleted')
                    : t('teacher.results.nobodyShare')
                }
                action={
                  <span className="empty-code">
                    <code>{test.test_code}</code>
                    <CopyButton text={test.test_code} successMessage={t('teacher.detail.codeCopied')} ariaLabel={t('teacher.common.copyCodeAria', { code: test.test_code })} />
                  </span>
                }
              />
            </div>
          ) : (
            <>
              <div className="results-toolbar">
                <div className="toolbar">
                  {(classOptions.length > 1 || filters.class) && (
                    <Select label={t('teacher.results.byClass')} hideLabel value={filters.class} onChange={(cls) => update({ class: cls })} options={classOptions} />
                  )}
                  <SearchInput label={t('teacher.results.searchLabel')} placeholder={t('teacher.results.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
                </div>
                <div className="results-export" role="group" aria-label={t('teacher.results.exportGroup')}>
                  <Button variant="secondary" icon={<FiFileText aria-hidden="true" />} onClick={() => runExport('pdf')} loading={exporting === 'pdf'} disabled={Boolean(exporting) && exporting !== 'pdf'} aria-label={t('teacher.results.downloadPdf')}>
                    PDF
                  </Button>
                  <Button variant="secondary" icon={<FiGrid aria-hidden="true" />} onClick={() => runExport('xlsx')} loading={exporting === 'xlsx'} disabled={Boolean(exporting) && exporting !== 'xlsx'} aria-label={t('teacher.results.downloadExcel')}>
                    Excel
                  </Button>
                </div>
              </div>
              <DataTable
                caption={t('teacher.results.caption')}
                columns={columns}
                rows={rows}
                loading={loading}
                ordering={filters.ordering}
                onOrderingChange={(ordering) => update({ ordering })}
                emptyContent={
                  <EmptyState
                    compact
                    icon={<FiAward />}
                    title={hasSearch ? t('teacher.tests.nothingFound') : t('teacher.results.none')}
                    description={hasSearch ? t('teacher.results.changeSearch') : undefined}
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
                label={t('teacher.results.paginationLabel')}
              />
              <p className="admin-note">
                <FiDownload aria-hidden="true" /> {filters.class ? t('teacher.results.exportNoteClass') : t('teacher.results.exportNote')}
              </p>
              <p className="admin-note" role="note">
                <FiMonitor aria-hidden="true" /> {deviceSignalNote()}
              </p>
              {filters.class && (
                <p className="admin-note" role="note">
                  {t('teacher.results.rankNote')}
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
