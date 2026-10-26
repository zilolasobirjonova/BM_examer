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
const SORT_OPTIONS = [
  { value: '-finished_at', label: 'Yangilari avval' },
  { value: 'finished_at', label: 'Eskilari avval' },
  { value: '-percentage', label: 'Natija: yuqoridan' },
  { value: 'percentage', label: 'Natija: pastdan' },
  { value: '-score', label: 'Ball: yuqoridan' },
  { value: 'score', label: 'Ball: pastdan' },
];

function buildColumns() {
  return [
    {
      key: 'test_title',
      header: 'Test',
      render: (r) => (
        <>
          <span className="cell-title">{r.test_title}</span>
          <span className="cell-sub">{r.test_code}</span>
        </>
      ),
    },
    { key: 'attempt_number', header: 'Urinish', render: (r) => `${r.attempt_number}-urinish` },
    { key: 'score', header: 'Ball', sortable: true, render: (r) => `${formatPoints(r.score)} / ${formatPoints(r.max_score)}` },
    { key: 'percentage', header: 'Natija', sortable: true, render: (r) => <PercentBar value={r.percentage} /> },
    {
      key: 'correct_answers',
      header: "To'g'ri / jami",
      render: (r) =>
        answersState(r) === 'open' ? (
          `${r.correct_answers} / ${r.total_questions}`
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">ko&apos;rsatilmaydi</span>
          </>
        ),
    },
    { key: 'duration_seconds', header: 'Vaqt', render: (r) => formatSeconds(r.duration_seconds) },
    { key: 'finished_at', header: 'Tugagan', sortable: true, render: (r) => formatDate(r.finished_at, { withTime: true }) },
    { key: 'submit_reason', header: 'Yakunlanishi', className: 'wrap', render: (r) => (submitReasonInfo(r.submit_reason) ? <SubmitReasonBadge reason={r.submit_reason} /> : '—') },
    { key: 'answers', header: 'Javoblar', render: (r) => <AnswersStateBadge state={answersState(r)} /> },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (r) => (
        <span className="row-links">
          <Link to={`/student/results/${r.id}`} aria-label={`Batafsil: ${r.test_title}, ${r.attempt_number}-urinish`}>
            Batafsil
          </Link>
          <Link to={`/student/tests/${r.test}/leaderboard`} aria-label={`Reyting: ${r.test_title}`}>
            Reyting
          </Link>
          {r.certificate_available === true && <CertificateButton attemptId={r.id} testTitle={r.test_title} variant="ghost" size="sm" label="Sertifikat" />}
        </span>
      ),
    },
  ];
}
const COLUMNS = buildColumns();

/** Tor ekran (<=640px): jadval o'rniga kartalar — asosiy ko'rsatkichlar gorizontal skrollsiz ko'rinadi. */
function ResultCards({ rows, loading, emptyContent }) {
  if (rows.length === 0) {
    return loading ? (
      <div role="status" aria-busy="true">
        <span className="sr-only">Yuklanmoqda…</span>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={150} radius="18px" style={{ marginBottom: 10 }} />
        ))}
      </div>
    ) : (
      emptyContent
    );
  }
  return (
    <ul className={`result-cards ${loading ? 'is-refreshing' : ''}`} aria-label="Natijalar tarixi" aria-busy={loading || undefined}>
      {rows.map((r) => {
        const state = answersState(r);
        return (
          <li key={r.id} className="rcard">
            <div className="rcard__head">
              <div className="rcard__title">
                <span className="cell-title">{r.test_title}</span>
                <span className="cell-sub">
                  {r.test_code} · {r.attempt_number}-urinish
                </span>
              </div>
              <AnswersStateBadge state={state} />
            </div>
            <PercentBar value={r.percentage} />
            <dl className="rcard__facts">
              <div>
                <dt>Ball</dt>
                <dd>
                  {formatPoints(r.score)} / {formatPoints(r.max_score)}
                </dd>
              </div>
              <div>
                <dt>To&apos;g&apos;ri / jami</dt>
                <dd>{state === 'open' ? `${r.correct_answers} / ${r.total_questions}` : '—'}</dd>
              </div>
              <div>
                <dt>Vaqt</dt>
                <dd>{formatSeconds(r.duration_seconds)}</dd>
              </div>
              <div>
                <dt>Tugagan</dt>
                <dd>{formatDate(r.finished_at, { withTime: true })}</dd>
              </div>
              {submitReasonInfo(r.submit_reason) && (
                <div>
                  <dt>Yakunlanishi</dt>
                  <dd>
                    <SubmitReasonBadge reason={r.submit_reason} />
                  </dd>
                </div>
              )}
            </dl>
            <div className="row-links">
              <Link to={`/student/results/${r.id}`} aria-label={`Batafsil: ${r.test_title}, ${r.attempt_number}-urinish`}>
                Batafsil
              </Link>
              <Link to={`/student/tests/${r.test}/leaderboard`} aria-label={`Reyting: ${r.test_title}`}>
                Reyting
              </Link>
              {r.certificate_available === true && <CertificateButton attemptId={r.id} testTitle={r.test_title} variant="ghost" size="sm" label="Sertifikat" />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Overview({ state, scopedTitle }) {
  const { data, error, loading, reload } = state;
  const results = useMemo(() => data?.results ?? [], [data]);
  const sum = useMemo(() => summarize(results, data?.count), [results, data]);
  const chart = useMemo(() => progressPoints(results, CHART_MAX_POINTS), [results]);
  const partial = Boolean(data) && data.count > results.length;

  if (error) return <ErrorState message={error.message} onRetry={reload} compact title="Ko'rsatkichlarni yuklab bo'lmadi" />;
  const wait = loading && !data;
  const base = partial ? `so'nggi ${OVERVIEW_LIMIT} urinish` : undefined;

  const description = chart.truncated
    ? `So'nggi ${CHART_MAX_POINTS} ta urinish ko'rsatilgan (jami ${data?.count ?? chart.total} ta)`
    : scopedTitle
      ? scopedTitle
      : "Urinishlar bo'yicha natija foizi";

  return (
    <>
      <section className="admin-section" aria-labelledby="sec-summary" aria-busy={loading}>
        <h2 id="sec-summary" className="sr-only">
          Umumiy ko&apos;rsatkichlar
        </h2>
        <div className="kpi-grid">
          <StatCard label="Jami urinishlar" value={data ? sum.attempts : undefined} icon={<FiActivity />} loading={wait} />
          <StatCard
            label="O'rtacha natija"
            value={data ? (sum.average == null ? '—' : formatPercent(sum.average)) : undefined}
            hint={base}
            icon={<FiPercent />}
            tone="info"
            loading={wait}
          />
          <StatCard
            label="Eng yaxshi natija"
            value={data ? (sum.best == null ? '—' : formatPercent(sum.best.percentage)) : undefined}
            hint={sum.best ? `${sum.best.test_title}, ${sum.best.attempt_number}-urinish${base ? ` (${base})` : ''}` : undefined}
            icon={<FiAward />}
            tone="success"
            loading={wait}
          />
        </div>
      </section>

      <section className="admin-section" aria-labelledby="sec-progress" aria-busy={loading}>
        <h2 id="sec-progress" className="sr-only">
          Progress grafigi
        </h2>
        {wait ? (
          <div role="status">
            <span className="sr-only">Grafik yuklanmoqda…</span>
            <Skeleton height={260} radius="18px" />
          </div>
        ) : (
          <ProgressChart title="Natijalar dinamikasi" description={description} points={chart.points} />
        )}
      </section>
    </>
  );
}

export default function StudentResults() {
  useDocumentTitle('Natijalarim');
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
      list.push({ value: testId, label: title || `Test #${testId}` });
    }
    return [{ value: '', label: 'Barcha testlar' }, ...list];
  }, [all.data, testId, table.data]);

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
      title={hasFilters ? 'Hech narsa topilmadi' : 'Natijalar yo‘q'}
      description={hasFilters ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Testni topshirgach natija shu yerda ko'rinadi."}
      action={
        hasFilters ? undefined : (
          <Link to="/student/tests" className="btn btn--primary btn--md">
            <span className="btn__label">Testlarga o&apos;tish</span>
          </Link>
        )
      }
    />
  );

  return (
    <div className="admin-page student-page">
      <PageHeader title="Natijalarim" description="Topshirgan urinishlaringiz, natijalaringiz dinamikasi va tahlili." />

      {brandNew ? (
        <EmptyState
          icon={<FiClipboard />}
          title="Hali test topshirmagansiz"
          description="Birinchi testni yeching — natijalaringiz va progressingiz shu yerda ko'rinadi."
          action={
            <Link to="/student/tests" className="btn btn--primary btn--md">
              <span className="btn__label">Testlarga o&apos;tish</span>
            </Link>
          }
        />
      ) : (
        <>
          {!badTest && <Overview state={overviewState} scopedTitle={scopedTitle} />}

          <section className="admin-section" aria-labelledby="sec-list">
            <div className="section-head">
              <h2 id="sec-list" className="admin-section__title">
                <FiTrendingUp aria-hidden="true" className="title-icon" /> Urinishlar tarixi
              </h2>
            </div>
            <div className="toolbar">
              <SearchInput label="Natijalarni qidirish" placeholder="Test nomi yoki kodi (BM-…)" value={filters.search} onChange={(search) => update({ search })} />
              <Select label="Test bo'yicha" hideLabel value={testId} onChange={(test) => update({ test })} options={options} />
              {isMobile && <Select label="Tartiblash" hideLabel value={ordering} onChange={(next) => update({ ordering: next })} options={SORT_OPTIONS} />}
            </div>

            {badTest ? (
              <ErrorState
                title="Bunday test topilmadi"
                message="Tanlangan test mavjud emas yoki sizda u bo'yicha natija yo'q. Filtrni tozalang."
                onRetry={() => update({ test: '' })}
                retryLabel="Filtrni tozalash"
              />
            ) : table.error ? (
              <ErrorState message={table.error.message} onRetry={handleRetry} />
            ) : (
              <>
                {isMobile ? (
                  <ResultCards rows={rows} loading={table.loading} emptyContent={emptyNode} />
                ) : (
                  <DataTable
                    caption="Natijalar tarixi"
                    columns={COLUMNS}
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
                  {table.loading ? '' : `${count} ta natija`}
                </p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
