import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FiActivity, FiAward, FiClipboard, FiPercent, FiTrendingUp } from 'react-icons/fi';
import { getMyResults } from '../../api/results';
import { ProgressChart } from '../../components/charts';
import { DataTable, EmptyState, ErrorState, PageHeader, PercentBar, Pagination, SearchInput, Select, Skeleton, StatCard } from '../../components/common';
import CertificateButton from '../../components/results/CertificateButton';
import { AnswersStateBadge } from '../../components/results/ResultBadge';
import SubmitReasonBadge from '../../components/results/SubmitReasonBadge';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMediaQuery from '../../hooks/useMediaQuery';
import useUrlFilters from '../../hooks/useUrlFilters';
import { formatDate } from '../../utils/formatDate';
import { submitReasonInfo } from '../../utils/grades';
import { formatPercent, formatSeconds } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
import { useI18n } from '../../i18n';
import {
  CHART_MAX_POINTS,
  DEFAULT_RESULT_ORDERING,
  OVERVIEW_LIMIT,
  answersState,
  progressPoints,
  safeOrdering,
  safeTestId,
  summarize,
  testOptionsFrom,
} from '../../utils/studentResults';
import '../admin/Admin.css';
import './Student.css';

const DEFAULT_FILTERS = { search: '', test: '', ordering: DEFAULT_RESULT_ORDERING, page: 1, pageSize: 10 };
const PAGE_SIZES = [10, 20, 50];
const MOBILE_QUERY = '(max-width: 640px)';
const SORT_KEYS = ['-finished_at', 'finished_at', '-percentage', 'percentage', '-score', 'score'];

function buildColumns(t) {
  return [
    {
      key: 'test_title',
      header: t('student.results.colTest'),
      render: (r) => (
        <>
          <span className="cell-title">{r.test_title}</span>
          <span className="cell-sub">{r.test_code}</span>
        </>
      ),
    },
    { key: 'attempt_number', header: t('student.results.colAttempt'), render: (r) => t('results.attemptNo', { n: r.attempt_number }) },
    { key: 'score', header: t('student.results.colScore'), sortable: true, render: (r) => `${formatPoints(r.score)} / ${formatPoints(r.max_score)}` },
    { key: 'percentage', header: t('student.results.colResult'), sortable: true, render: (r) => <PercentBar value={r.percentage} /> },
    {
      key: 'correct_answers',
      header: t('student.results.colCorrect'),
      render: (r) =>
        answersState(r) === 'open' ? (
          `${r.correct_answers} / ${r.total_questions}`
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t('student.results.notShown')}</span>
          </>
        ),
    },
    { key: 'duration_seconds', header: t('student.results.colTime'), render: (r) => formatSeconds(r.duration_seconds) },
    { key: 'finished_at', header: t('student.results.colFinished'), sortable: true, render: (r) => formatDate(r.finished_at, { withTime: true }) },
    { key: 'submit_reason', header: t('student.results.colReason'), className: 'wrap', render: (r) => (submitReasonInfo(r.submit_reason) ? <SubmitReasonBadge reason={r.submit_reason} /> : '—') },
    { key: 'answers', header: t('student.results.colAnswers'), render: (r) => <AnswersStateBadge state={answersState(r)} /> },
    {
      key: 'actions',
      header: t('student.results.colActions'),
      hideHeader: true,
      render: (r) => (
        <span className="row-links">
          <Link to={`/student/results/${r.id}`} aria-label={t('student.results.detailsAria', { title: r.test_title, attempt: t('results.attemptNo', { n: r.attempt_number }) })}>
            {t('student.results.details')}
          </Link>
          <Link to={`/student/tests/${r.test}/leaderboard`} aria-label={t('student.results.rankingAria', { title: r.test_title })}>
            {t('student.results.ranking')}
          </Link>
          {r.certificate_available === true && <CertificateButton attemptId={r.id} testTitle={r.test_title} variant="ghost" size="sm" label={t('student.results.certificate')} />}
        </span>
      ),
    },
  ];
}


/** Tor ekran (<=640px): jadval o'rniga kartalar — asosiy ko'rsatkichlar gorizontal skrollsiz ko'rinadi. */
function ResultCards({ rows, loading, emptyContent }) {
  const { t } = useI18n();
  if (rows.length === 0) {
    return loading ? (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t('common.loading')}</span>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={150} radius="18px" style={{ marginBottom: 10 }} />
        ))}
      </div>
    ) : (
      emptyContent
    );
  }
  return (
    <ul className={`result-cards ${loading ? 'is-refreshing' : ''}`} aria-label={t('student.results.historyLabel')} aria-busy={loading || undefined}>
      {rows.map((r) => {
        const state = answersState(r);
        return (
          <li key={r.id} className="rcard">
            <div className="rcard__head">
              <div className="rcard__title">
                <span className="cell-title">{r.test_title}</span>
                <span className="cell-sub">
                  {r.test_code} · {t('results.attemptNo', { n: r.attempt_number })}
                </span>
              </div>
              <AnswersStateBadge state={state} />
            </div>
            <PercentBar value={r.percentage} />
            <dl className="rcard__facts">
              <div>
                <dt>{t('student.results.colScore')}</dt>
                <dd>
                  {formatPoints(r.score)} / {formatPoints(r.max_score)}
                </dd>
              </div>
              <div>
                <dt>{t('student.results.colCorrect')}</dt>
                <dd>{state === 'open' ? `${r.correct_answers} / ${r.total_questions}` : '—'}</dd>
              </div>
              <div>
                <dt>{t('student.results.colTime')}</dt>
                <dd>{formatSeconds(r.duration_seconds)}</dd>
              </div>
              <div>
                <dt>{t('student.results.colFinished')}</dt>
                <dd>{formatDate(r.finished_at, { withTime: true })}</dd>
              </div>
              {submitReasonInfo(r.submit_reason) && (
                <div>
                  <dt>{t('student.results.colReason')}</dt>
                  <dd>
                    <SubmitReasonBadge reason={r.submit_reason} />
                  </dd>
                </div>
              )}
            </dl>
            <div className="row-links">
              <Link to={`/student/results/${r.id}`} aria-label={t('student.results.detailsAria', { title: r.test_title, attempt: t('results.attemptNo', { n: r.attempt_number }) })}>
                {t('student.results.details')}
              </Link>
              <Link to={`/student/tests/${r.test}/leaderboard`} aria-label={t('student.results.rankingAria', { title: r.test_title })}>
                {t('student.results.ranking')}
              </Link>
              {r.certificate_available === true && <CertificateButton attemptId={r.id} testTitle={r.test_title} variant="ghost" size="sm" label={t('student.results.certificate')} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Overview({ state, scopedTitle }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = state;
  const results = useMemo(() => data?.results ?? [], [data]);
  const sum = useMemo(() => summarize(results, data?.count), [results, data]);
  const chart = useMemo(() => progressPoints(results, CHART_MAX_POINTS), [results]);
  const partial = Boolean(data) && data.count > results.length;

  if (error) return <ErrorState message={error.message} onRetry={reload} compact title={t('student.results.kpiFailed')} />;
  const wait = loading && !data;
  const base = partial ? t('student.dashboard.averageHint', { count: OVERVIEW_LIMIT }) : undefined;

  const description = chart.truncated
    ? t('student.results.chartTruncated', { shown: CHART_MAX_POINTS, total: data?.count ?? chart.total })
    : scopedTitle
      ? scopedTitle
      : t('student.results.chartByAttempt');

  return (
    <>
      <section className="admin-section" aria-labelledby="sec-summary" aria-busy={loading}>
        <h2 id="sec-summary" className="sr-only">
          {t('student.results.summary')}
        </h2>
        <div className="kpi-grid">
          <StatCard label={t('student.results.totalAttempts')} value={data ? sum.attempts : undefined} icon={<FiActivity />} loading={wait} />
          <StatCard
            label={t('student.dashboard.kpiAverage')}
            value={data ? (sum.average == null ? '—' : formatPercent(sum.average)) : undefined}
            hint={base}
            icon={<FiPercent />}
            tone="info"
            loading={wait}
          />
          <StatCard
            label={t('student.results.best')}
            value={data ? (sum.best == null ? '—' : formatPercent(sum.best.percentage)) : undefined}
            hint={sum.best ? `${sum.best.test_title}, ${t('results.attemptNo', { n: sum.best.attempt_number })}${base ? ` (${base})` : ''}` : undefined}
            icon={<FiAward />}
            tone="success"
            loading={wait}
          />
        </div>
      </section>

      <section className="admin-section" aria-labelledby="sec-progress" aria-busy={loading}>
        <h2 id="sec-progress" className="sr-only">
          {t('student.results.progressTitle')}
        </h2>
        {wait ? (
          <div role="status">
            <span className="sr-only">{t('student.results.chartLoading')}</span>
            <Skeleton height={260} radius="18px" />
          </div>
        ) : (
          <ProgressChart title={t('student.results.chartTitle')} description={description} points={chart.points} />
        )}
      </section>
    </>
  );
}

export default function StudentResults() {
  const { t } = useI18n();
  useDocumentTitle(t('student.results.docTitle'));
  const columns = useMemo(() => buildColumns(t), [t]);
  const sortOptions = SORT_KEYS.map((value) => ({ value, label: t(`student.results.sort.${value}`) }));
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const ordering = safeOrdering(filters.ordering);
  const testId = safeTestId(filters.test);

  const params = { page: filters.page, page_size: filters.pageSize, test: testId, search: filters.search, ordering };
  const table = useAsync((signal) => getMyResults(params, { signal }), JSON.stringify(params));
  // Filtrsiz umumiy ko'rinish: test variantlari, bo'sh holat; test tanlansa — grafik/ko'rsatkichlar shu test bo'yicha.
  const all = useAsync((signal) => getMyResults({ page_size: OVERVIEW_LIMIT }, { signal }), 'student-results-all');
  const scoped = useAsync(
    (signal) => (testId ? getMyResults({ page_size: OVERVIEW_LIMIT, test: testId }, { signal }) : Promise.resolve(null)),
    `student-results-scoped-${testId}`,
  );

  const options = useMemo(() => {
    const list = testOptionsFrom(all.data?.results).map((o) => ({ value: String(o.test), label: o.test_title }));
    if (testId && !list.some((o) => o.value === testId)) {
      const title = table.data?.results?.[0]?.test_title;
      list.push({ value: testId, label: title || t('student.results.testNo', { id: testId }) });
    }
    return [{ value: '', label: t('student.results.allTests') }, ...list];
  }, [all.data, testId, table.data, t]);

  const overviewState = testId ? scoped : all;
  const scopedTitle = testId ? options.find((o) => o.value === testId)?.label : '';

  const rows = table.data?.results ?? [];
  const count = table.data?.count ?? 0;
  const hasFilters = Boolean(filters.search || testId);
  const brandNew = Boolean(all.data) && all.data.count === 0;

  // `?test=<mavjud bo'lmagan id>`: backend 400 qaytaradi — qayta urinish foydasiz, filtrni tozalash kerak.
  const badTest = Boolean(testId) && (table.error?.status === 400 || scoped.error?.status === 400);

  const handleRetry = () => {
    if (table.error?.status === 404 && filters.page > 1) update({ page: 1 });
    else table.reload();
  };

  const emptyNode = (
    <EmptyState
      compact
      icon={<FiClipboard />}
      title={hasFilters ? t('student.tests.nothingTitle') : t('student.results.noneTitle')}
      description={hasFilters ? t('student.results.nothingDesc') : t('student.results.noneDesc')}
      action={
        hasFilters ? undefined : (
          <Link to="/student/tests" className="btn btn--primary btn--md">
            <span className="btn__label">{t('student.results.toTests')}</span>
          </Link>
        )
      }
    />
  );

  return (
    <div className="admin-page student-page">
      <PageHeader title={t('student.results.title')} description={t('student.results.description')} />

      {brandNew ? (
        <EmptyState
          icon={<FiClipboard />}
          title={t('student.dashboard.noResultsTitle')}
          description={t('student.results.brandNewDesc')}
          action={
            <Link to="/student/tests" className="btn btn--primary btn--md">
              <span className="btn__label">{t('student.results.toTests')}</span>
            </Link>
          }
        />
      ) : (
        <>
          {!badTest && <Overview state={overviewState} scopedTitle={scopedTitle} />}

          <section className="admin-section" aria-labelledby="sec-list">
            <div className="section-head">
              <h2 id="sec-list" className="admin-section__title">
                <FiTrendingUp aria-hidden="true" className="title-icon" /> {t('student.results.history')}
              </h2>
            </div>
            <div className="toolbar">
              <SearchInput label={t('student.results.searchLabel')} placeholder={t('student.results.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
              <Select label={t('student.results.byTest')} hideLabel value={testId} onChange={(test) => update({ test })} options={options} />
              {isMobile && <Select label={t('student.results.sortLabel')} hideLabel value={ordering} onChange={(next) => update({ ordering: next })} options={sortOptions} />}
            </div>

            {badTest ? (
              <ErrorState
                title={t('student.results.badTestTitle')}
                message={t('student.results.badTestMessage')}
                onRetry={() => update({ test: '' })}
                retryLabel={t('student.results.clearFilter')}
              />
            ) : table.error ? (
              <ErrorState message={table.error.message} onRetry={handleRetry} />
            ) : (
              <>
                {isMobile ? (
                  <ResultCards rows={rows} loading={table.loading} emptyContent={emptyNode} />
                ) : (
                  <DataTable
                    caption={t('student.results.historyLabel')}
                    columns={columns}
                    rows={rows}
                    loading={table.loading}
                    ordering={ordering}
                    onOrderingChange={(next) => update({ ordering: next })}
                    emptyContent={emptyNode}
                  />
                )}
                <Pagination
                  page={filters.page}
                  pageSize={filters.pageSize}
                  count={count}
                  disabled={table.loading}
                  pageSizeOptions={PAGE_SIZES}
                  onPageChange={(page) => update({ page })}
                  onPageSizeChange={(pageSize) => update({ pageSize })}
                />
                <p className="sr-only" role="status" aria-live="polite">
                  {table.loading ? '' : t('student.results.countSr', { count })}
                </p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
