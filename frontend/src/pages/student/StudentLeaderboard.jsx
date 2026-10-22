import { Link, useParams } from 'react-router-dom';
import { FiClipboard, FiInfo } from 'react-icons/fi';
import { getLeaderboard } from '../../api/results';
import { DataTable, EmptyState, ErrorState, PageHeader, PercentBar, Pagination, Skeleton } from '../../components/common';
import RankBadge from '../../components/results/RankBadge';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useMediaQuery from '../../hooks/useMediaQuery';
import useUrlFilters from '../../hooks/useUrlFilters';
import { formatSeconds } from '../../utils/labels';
import { formatPoints } from '../../utils/formatScore';
import '../admin/Admin.css';
import './Student.css';

const DEFAULT_FILTERS = { page: 1, pageSize: 20 };
const PAGE_SIZES = [10, 20, 50];
const MOBILE_QUERY = '(max-width: 640px)';
const BACK = { to: '/student/results', label: 'Natijalarim' };

const COLUMNS = [
  { key: 'rank', header: "O'rin", width: 90, render: (r) => <RankBadge rank={r.rank} /> },
  {
    key: 'student',
    header: "O'quvchi",
    render: (r) => (
      <>
        <span className="cell-title">{r.student}</span>
        {r.is_me && (
          <>
            {' '}
            <span className="leader-me__tag">Siz</span>
          </>
        )}
        <span className="cell-sub">{r.username}</span>
      </>
    ),
  },
  { key: 'percentage', header: 'Natija', render: (r) => <PercentBar value={r.percentage} /> },
  { key: 'score', header: 'Ball', render: (r) => formatPoints(r.score) },
  { key: 'duration_seconds', header: 'Vaqt', render: (r) => formatSeconds(r.duration_seconds) },
  { key: 'attempt_number', header: 'Urinish', render: (r) => `${r.attempt_number}-urinish` },
];

/** Tor ekran (<=640px): jadval o'rniga kartalar (o'rin, ism, foiz, ball, vaqt, urinish gorizontal skrollsiz). */
function LeaderCards({ rows, loading, emptyContent }) {
  if (rows.length === 0) {
    if (!loading) return emptyContent;
    return (
      <div role="status">
        <span className="sr-only">Yuklanmoqda…</span>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={118} radius="18px" style={{ marginBottom: 10 }} />
        ))}
      </div>
    );
  }
  return (
    <ol className={`result-cards ${loading ? 'is-refreshing' : ''}`} aria-label="Test reytingi" aria-busy={loading || undefined}>
      {rows.map((r) => (
        <li key={r.rank} className={`rcard ${r.is_me ? 'leader-me-card' : ''}`}>
          <div className="rcard__head">
            <div className="rcard__rank">
              <RankBadge rank={r.rank} />
            </div>
            <div className="rcard__title">
              <span className="cell-title">{r.student}</span>
              {r.is_me && (
                <>
                  {' '}
                  <span className="leader-me__tag">Siz</span>
                </>
              )}
              <span className="cell-sub">{r.username}</span>
            </div>
          </div>
          <PercentBar value={r.percentage} />
          <dl className="rcard__facts rcard__facts--3">
            <div>
              <dt>Ball</dt>
              <dd>{formatPoints(r.score)}</dd>
            </div>
            <div>
              <dt>Vaqt</dt>
              <dd>{formatSeconds(r.duration_seconds)}</dd>
            </div>
            <div>
              <dt>Urinish</dt>
              <dd>{r.attempt_number}-urinish</dd>
            </div>
          </dl>
        </li>
      ))}
    </ol>
  );
}

/**
 * Test reytingi (har o'quvchining eng yaxshi urinishi). Boshqa o'quvchilarning ismi/logini backend'da maskalangan —
 * mijoz ularni o'zgartirmaydi. Faqat shu testni kamida bir marta tugatgan o'quvchi ko'radi (aks holda 404).
 */
export default function StudentLeaderboard() {
  const { id } = useParams();
  const valid = /^[1-9]\d{0,17}$/.test(id || '');
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const params = { page: filters.page, page_size: filters.pageSize };
  const { data, error, loading, reload } = useAsync(
    (signal) => (valid ? getLeaderboard(id, params, { signal }) : Promise.reject({ isAxiosError: true, response: { status: 404, data: {} } })),
    `student-leaderboard-${id}-${JSON.stringify(params)}`,
  );
  const test = data?.test;
  useDocumentTitle(test ? `Reyting: ${test.title}` : 'Reyting');

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;

  if (error) {
    const gone = error.status === 404;
    // 404 + 1-sahifadan keyingi sahifa: reyting bor, lekin sahifa yo'q (masalan, ro'yxat qisqargan).
    const badPage = gone && filters.page > 1;
    return (
      <div className="admin-page student-page">
        <PageHeader title="Reyting" back={BACK} />
        <ErrorState
          title={badPage ? 'Bu sahifa mavjud emas' : gone ? 'Reyting mavjud emas' : "Reytingni yuklab bo'lmadi"}
          message={
            badPage
              ? "Reyting qisqargan bo'lishi mumkin. Birinchi sahifaga qayting."
              : gone
                ? "Reytingni ko'rish uchun avval shu testni kamida bir marta yakunlashingiz kerak. Test mavjud bo'lmasligi yoki hali e'lon qilinmagan bo'lishi ham mumkin."
                : error.message
          }
          onRetry={badPage ? () => update({ page: 1 }) : gone ? undefined : reload}
          retryLabel={badPage ? '1-sahifaga qaytish' : undefined}
        />
        {gone && !badPage && (
          <p style={{ marginTop: 14, textAlign: 'center' }}>
            <Link to="/student/tests" className="btn btn--secondary btn--md">
              <span className="btn__label">Testlarga o&apos;tish</span>
            </Link>
          </p>
        )}
      </div>
    );
  }

  const emptyNode = <EmptyState compact icon={<FiClipboard />} title="Reytingda hali hech kim yo‘q" />;

  return (
    <div className="admin-page student-page">
      <PageHeader
        title="Reyting"
        description={test ? `${test.title} · ${test.test_code}` : undefined}
        back={BACK}
        actions={
          test && (
            <Link to="/student/results" className="btn btn--secondary btn--md">
              <span className="btn__label">Mening natijalarim</span>
            </Link>
          )
        }
      />
      <p className="leader-note">
        <FiInfo aria-hidden="true" /> Maxfiylik uchun boshqa o&apos;quvchilarning ismi qisqartirilgan. Har o&apos;quvchining eng yaxshi urinishi hisobga olinadi (avval natija, teng bo&apos;lsa tezroq tugatgan).
      </p>
      <section aria-labelledby="leader-title">
        <h2 id="leader-title" className="sr-only">
          Reyting jadvali
        </h2>
        {isMobile ? (
          <LeaderCards rows={rows} loading={loading} emptyContent={emptyNode} />
        ) : (
          <DataTable
            caption="Test reytingi"
            columns={COLUMNS}
            rows={rows}
            getRowKey={(r) => r.rank}
            loading={loading}
            rowClassName={(r) => (r.is_me ? 'leader-me' : '')}
            emptyContent={emptyNode}
          />
        )}
        <Pagination
          page={filters.page}
          pageSize={filters.pageSize}
          count={count}
          disabled={loading}
          pageSizeOptions={PAGE_SIZES}
          onPageChange={(page) => update({ page })}
          onPageSizeChange={(pageSize) => update({ pageSize })}
        />
      </section>
    </div>
  );
}
