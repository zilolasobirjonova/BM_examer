import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiAward, FiCheck, FiHelpCircle } from 'react-icons/fi';
import { getTest, listTestQuestions } from '../../api/tests';
import { getTestResults } from '../../api/results';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import {
  Badge,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Skeleton,
  StatCard,
} from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_VARIANTS,
  QUESTION_TYPE_LABELS,
  SHOW_RESULTS_LABELS,
  STATUS_LABELS,
  STATUS_VARIANTS,
  formatPercent,
  formatSeconds,
  label,
} from '../../utils/labels';
import './Admin.css';
import { formatPoints, formatScore } from '../../utils/formatScore';
import TotalPoints from '../teacher/TotalPoints';
import { gradesOrAll } from '../../utils/grades';
import { formatLanguage } from '../../utils/languageLevels';
import './AdminTestDetail.css';

function Settings({ test }) {
  const items = [
    ['Kod', <span key="c" className="cell-mono">{test.test_code}</span>],
    ['Fan', test.subject_name],
    ["O'qituvchi", `@${test.created_by_name}`],
    ['Holati', <Badge key="s" variant={STATUS_VARIANTS[test.status]}>{label(STATUS_LABELS, test.status)}</Badge>],
    ['Qiyinlik', <Badge key="d" variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>],
    ['Sinf darajalari', gradesOrAll(test.grade_levels)],
    ['Til va daraja', formatLanguage(test.language, test.language_level) || "Yo'q"],
    ['Davomiyligi', `${test.duration_minutes} daqiqa`],
    ['Savollar soni', test.questions_count ?? 0],
    ['Urinishlar chegarasi', test.max_attempts === 0 ? 'Cheksiz' : test.max_attempts],
    ['Savollar aralashtiriladi', test.shuffle_questions ? 'Ha' : "Yo'q"],
    ['Variantlar aralashtiriladi', test.shuffle_choices ? 'Ha' : "Yo'q"],
    ["To'liq ekran talab qilinadi", test.require_fullscreen ? 'Ha' : "Yo'q"],
    ['Natijani ko\'rsatish', label(SHOW_RESULTS_LABELS, test.show_results)],
    ['Yaratilgan', formatDate(test.created_at, { withTime: true })],
  ];
  return (
    <section className="card detail-card" aria-labelledby="sec-settings">
      <h2 id="sec-settings">Test sozlamalari</h2>
      {test.description && <p className="detail-desc">{test.description}</p>}
      <dl className="detail-dl">
        {items.map(([term, value]) => (
          <div key={term} className="detail-dl__row">
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function QuestionsSection({ testId }) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const params = { page, page_size: pageSize };
  const { data, error, loading, reload } = useAsync((signal) => listTestQuestions(testId, params, { signal }), `${testId}:${page}`);
  const rows = data?.results ?? [];
  const offset = (page - 1) * pageSize;

  return (
    <section className="admin-section" aria-labelledby="sec-questions" aria-busy={loading}>
      <h2 id="sec-questions" className="admin-section__title">
        Savollar {data ? <span className="count-chip">{data.count}</span> : null}
      </h2>
      {data && data.count > 0 && <TotalPoints testId={testId} known={data.count === rows.length ? rows : undefined} />}
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <div className="card" role="status">
          <span className="sr-only">Savollar yuklanmoqda…</span>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="50%" style={{ marginTop: 12 }} />
          <Skeleton height={14} width="40%" style={{ marginTop: 8 }} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState compact icon={<FiHelpCircle />} title="Bu testda hali savollar yo'q" />
        </div>
      ) : (
        <>
          <ol className="question-list" style={{ '--q-start': offset }}>
            {rows.map((q) => (
              <li key={q.id} className="question card">
                <div className="question__meta">
                  <Badge variant="primary">{label(QUESTION_TYPE_LABELS, q.question_type)}</Badge>
                  <Badge variant={DIFFICULTY_VARIANTS[q.difficulty]}>{label(DIFFICULTY_LABELS, q.difficulty)}</Badge>
                  <span className="question__points">{formatPoints(q.points)} ball</span>
                </div>
                <MathRenderer as="div" className="question__text" text={q.text} />
                {q.image && <img className="question__image" src={q.image} alt="Savolga ilova qilingan rasm" loading="lazy" decoding="async" />}
                <ul className="choices">
                  {(q.choices || []).map((c) => (
                    <li key={c.id} className={`choice ${c.is_correct ? 'is-correct' : ''}`}>
                      <span className="choice__mark" aria-hidden="true">
                        {c.is_correct ? <FiCheck /> : null}
                      </span>
                      <MathRenderer className="choice__text" text={c.text} />
                      {c.is_correct && <span className="choice__tag">To&apos;g&apos;ri javob</span>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <Pagination page={page} pageSize={pageSize} count={data.count} disabled={loading} onPageChange={setPage} label="Savollar sahifalash" />
        </>
      )}
    </section>
  );
}

function ResultsSection({ testId }) {
  const [filters, setFilters] = useState({ search: '', ordering: '', page: 1, pageSize: 10 });
  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => getTestResults(testId, params, { signal }), `${testId}:${JSON.stringify(params)}`);

  const rows = data?.results ?? [];
  const summary = data?.summary;
  // Urinish yo'q bo'lsa foizlar "0%" emas, "—" (dashboard bilan izchil: ma'lumot yo'q != 0%).
  const pct = (value) => (summary ? (summary.attempts ? formatPercent(value) : '—') : undefined);

  const columns = [
    { key: 'rank', header: "O'rin", className: 'is-num', render: (r) => <strong>{r.rank ?? '—'}</strong> },
    {
      key: 'student',
      header: "O'quvchi",
      render: (r) => (
        <>
          <span className="cell-title">{r.student.full_name}</span>
          <span className="cell-sub">@{r.student.username}</span>
        </>
      ),
    },
    { key: 'attempt_number', header: 'Urinish', sortable: true, className: 'is-num' },
    { key: 'score', header: 'Ball', sortable: true, className: 'is-num', render: (r) => formatScore(r.score, r.max_score) },
    { key: 'percentage', header: 'Foiz', sortable: true, className: 'is-num', render: (r) => <strong>{formatPercent(r.percentage)}</strong> },
    { key: 'correct_answers', header: "To'g'ri", className: 'is-num', render: (r) => `${r.correct_answers} / ${r.total_questions}` },
    { key: 'duration', header: 'Vaqt', sortable: true, className: 'is-num', render: (r) => formatSeconds(r.duration_seconds) },
    { key: 'tab_switches', header: 'Tab almashish', className: 'is-num' },
    { key: 'device_switches', header: 'Qurilma almashtirish', className: 'is-num', render: (r) => <DeviceSwitches value={r.device_switches} /> },
    { key: 'finished_at', header: 'Tugagan', sortable: true, render: (r) => formatDate(r.finished_at, { withTime: true }) },
  ];

  return (
    <section className="admin-section" aria-labelledby="sec-results" aria-busy={loading}>
      <h2 id="sec-results" className="admin-section__title">
        Natijalar va reyting
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label="Urinishlar" value={summary?.attempts} loading={!summary} icon={<FiAward />} />
            <StatCard label="O'quvchilar" value={summary?.students} loading={!summary} />
            <StatCard label="O'rtacha natija" value={pct(summary?.avg_percentage)} loading={!summary} tone="info" />
            <StatCard label="Eng yuqori" value={pct(summary?.max_percentage)} loading={!summary} tone="success" />
            <StatCard label="Eng past" value={pct(summary?.min_percentage)} loading={!summary} tone="warning" />
          </div>
          <div className="toolbar">
            <SearchInput label="O'quvchini qidirish" placeholder="O'quvchi logini yoki ismi…" onChange={(search) => update({ search })} />
          </div>
          <DataTable
            caption="Test natijalari va reyting"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiAward />}
                title={filters.search ? 'Hech narsa topilmadi' : "Hali natijalar yo'q"}
                description={filters.search ? "Boshqa so'z bilan qidirib ko'ring." : "O'quvchilar testni tugatgach natijalar shu yerda ko'rinadi."}
              />
            }
          />
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            count={data?.count ?? 0}
            disabled={loading}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize })}
            label="Natijalar sahifalash"
          />
        </>
      )}
    </section>
  );
}

export default function AdminTestDetail() {
  const { id } = useParams();
  const { data: test, error, loading, reload } = useAsync((signal) => getTest(id, { signal }), String(id));
  useDocumentTitle(test ? `${test.title} — test` : 'Test');

  const back = { to: '/admin/tests', label: 'Testlar ro\'yxatiga qaytish' };

  if (error) {
    return (
      <div className="admin-page">
        <PageHeader title="Test" back={back} />
        <ErrorState
          title={error.status === 404 ? 'Test topilmadi' : "Testni yuklab bo'lmadi"}
          message={error.message}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </div>
    );
  }

  if (loading || !test) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title="Test yuklanmoqda…" back={back} />
        <div className="card" role="status">
          <span className="sr-only">Test yuklanmoqda…</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
          <Skeleton height={14} width="80%" style={{ marginTop: 8 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <PageHeader title={test.title} back={back} description="Faqat ko'rish: admin testni o'zgartira olmaydi." />
      <div className="admin-section">
        <Settings test={test} />
      </div>
      <QuestionsSection testId={id} />
      <ResultsSection testId={id} />
    </div>
  );
}
