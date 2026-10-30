import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiAward, FiCheck, FiHelpCircle } from 'react-icons/fi';
import { getTest, listTestQuestions } from '../../api/tests';
import { getTestResults } from '../../api/results';
import DeviceSwitches from '../../components/results/DeviceSwitches';
import { AcceptedAnswers } from '../../components/results/ShortAnswer';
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
import { useI18n } from '../../i18n';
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
import { formatScore, pointsLabel } from '../../utils/formatScore';
import TotalPoints from '../teacher/TotalPoints';
import { gradesOrAll } from '../../utils/grades';
import { formatLanguage } from '../../utils/languageLevels';
import './AdminTestDetail.css';

function Settings({ test }) {
  const { t } = useI18n();
  const yesNo = (v) => (v ? t('admin.yes') : t('admin.no'));
  const items = [
    [t('admin.testDetail.settings.code'), <span key="c" className="cell-mono">{test.test_code}</span>],
    [t('admin.testDetail.settings.subject'), test.subject_name],
    [t('admin.testDetail.settings.teacher'), `@${test.created_by_name}`],
    [t('admin.testDetail.settings.status'), <Badge key="s" variant={STATUS_VARIANTS[test.status]}>{label(STATUS_LABELS, test.status)}</Badge>],
    [t('admin.testDetail.settings.difficulty'), <Badge key="d" variant={DIFFICULTY_VARIANTS[test.difficulty]}>{label(DIFFICULTY_LABELS, test.difficulty)}</Badge>],
    [t('admin.testDetail.settings.grades'), gradesOrAll(test.grade_levels)],
    [t('admin.testDetail.settings.language'), formatLanguage(test.language, test.language_level) || t('admin.testDetail.settings.languageNone')],
    [t('admin.testDetail.settings.duration'), t('admin.testDetail.settings.minutes', { n: test.duration_minutes })],
    [t('admin.testDetail.settings.questionsCount'), test.questions_count ?? 0],
    [t('admin.testDetail.settings.maxAttempts'), test.max_attempts === 0 ? t('admin.testDetail.settings.unlimited') : test.max_attempts],
    [t('admin.testDetail.settings.shuffleQuestions'), yesNo(test.shuffle_questions)],
    [t('admin.testDetail.settings.shuffleChoices'), yesNo(test.shuffle_choices)],
    [t('admin.testDetail.settings.showResults'), label(SHOW_RESULTS_LABELS, test.show_results)],
    [t('admin.testDetail.settings.created'), formatDate(test.created_at, { withTime: true })],
  ];
  return (
    <section className="card detail-card" aria-labelledby="sec-settings">
      <h2 id="sec-settings">{t('admin.testDetail.settings.title')}</h2>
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
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const params = { page, page_size: pageSize };
  const { data, error, loading, reload } = useAsync((signal) => listTestQuestions(testId, params, { signal }), `${testId}:${page}`);
  const rows = data?.results ?? [];
  const offset = (page - 1) * pageSize;

  return (
    <section className="admin-section" aria-labelledby="sec-questions" aria-busy={loading}>
      <h2 id="sec-questions" className="admin-section__title">
        {t('admin.testDetail.questions.title')} {data ? <span className="count-chip">{data.count}</span> : null}
      </h2>
      {data && data.count > 0 && <TotalPoints testId={testId} known={data.count === rows.length ? rows : undefined} />}
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <div className="card" role="status">
          <span className="sr-only">{t('admin.testDetail.questions.loading')}</span>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="50%" style={{ marginTop: 12 }} />
          <Skeleton height={14} width="40%" style={{ marginTop: 8 }} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState compact icon={<FiHelpCircle />} title={t('admin.testDetail.questions.empty')} />
        </div>
      ) : (
        <>
          <ol className="question-list" style={{ '--q-start': offset }}>
            {rows.map((q) => (
              <li key={q.id} className="question card">
                <div className="question__meta">
                  <Badge variant="primary">{label(QUESTION_TYPE_LABELS, q.question_type)}</Badge>
                  <Badge variant={DIFFICULTY_VARIANTS[q.difficulty]}>{label(DIFFICULTY_LABELS, q.difficulty)}</Badge>
                  <span className="question__points">{pointsLabel(q.points)}</span>
                </div>
                <MathRenderer as="div" className="question__text" text={q.text} />
                {q.image && <img className="question__image" src={q.image} alt={t('admin.testDetail.questions.image')} loading="lazy" decoding="async" />}
                {q.question_type === 'short_answer' && <AcceptedAnswers answers={q.accepted_answers} />}
                <ul className="choices">
                  {(q.choices || []).map((c) => (
                    <li key={c.id} className={`choice ${c.is_correct ? 'is-correct' : ''}`}>
                      <span className="choice__mark" aria-hidden="true">
                        {c.is_correct ? <FiCheck /> : null}
                      </span>
                      <MathRenderer className="choice__text" text={c.text} />
                      {c.is_correct && <span className="choice__tag">{t('admin.testDetail.questions.correct')}</span>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <Pagination page={page} pageSize={pageSize} count={data.count} disabled={loading} onPageChange={setPage} label={t('admin.testDetail.questions.pagination')} />
        </>
      )}
    </section>
  );
}

function ResultsSection({ testId }) {
  const { t } = useI18n();
  const [filters, setFilters] = useState({ search: '', ordering: '', page: 1, pageSize: 10 });
  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => getTestResults(testId, params, { signal }), `${testId}:${JSON.stringify(params)}`);

  const rows = data?.results ?? [];
  const summary = data?.summary;
  // Urinish yo'q bo'lsa foizlar "0%" emas, "—" (dashboard bilan izchil: ma'lumot yo'q != 0%).
  const pct = (value) => (summary ? (summary.attempts ? formatPercent(value) : '—') : undefined);

  const columns = [
    { key: 'rank', header: t('admin.testDetail.results.colRank'), className: 'is-num', render: (r) => <strong>{r.rank ?? '—'}</strong> },
    {
      key: 'student',
      header: t('admin.testDetail.results.colStudent'),
      render: (r) => (
        <>
          <span className="cell-title">{r.student.full_name}</span>
          <span className="cell-sub">@{r.student.username}</span>
        </>
      ),
    },
    { key: 'attempt_number', header: t('admin.testDetail.results.colAttempt'), sortable: true, className: 'is-num' },
    { key: 'score', header: t('admin.testDetail.results.colScore'), sortable: true, className: 'is-num', render: (r) => formatScore(r.score, r.max_score) },
    { key: 'percentage', header: t('admin.testDetail.results.colPercent'), sortable: true, className: 'is-num', render: (r) => <strong>{formatPercent(r.percentage)}</strong> },
    { key: 'correct_answers', header: t('admin.testDetail.results.colCorrect'), className: 'is-num', render: (r) => `${r.correct_answers} / ${r.total_questions}` },
    { key: 'duration', header: t('admin.testDetail.results.colTime'), sortable: true, className: 'is-num', render: (r) => formatSeconds(r.duration_seconds) },
    { key: 'tab_switches', header: t('admin.testDetail.results.colTabs'), className: 'is-num' },
    { key: 'device_switches', header: t('admin.testDetail.results.colDevices'), className: 'is-num', render: (r) => <DeviceSwitches value={r.device_switches} /> },
    { key: 'finished_at', header: t('admin.testDetail.results.colFinished'), sortable: true, render: (r) => formatDate(r.finished_at, { withTime: true }) },
  ];

  return (
    <section className="admin-section" aria-labelledby="sec-results" aria-busy={loading}>
      <h2 id="sec-results" className="admin-section__title">
        {t('admin.testDetail.results.title')}
      </h2>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="kpi-grid">
            <StatCard label={t('admin.testDetail.results.attempts')} value={summary?.attempts} loading={!summary} icon={<FiAward />} />
            <StatCard label={t('admin.testDetail.results.students')} value={summary?.students} loading={!summary} />
            <StatCard label={t('admin.testDetail.results.average')} value={pct(summary?.avg_percentage)} loading={!summary} tone="info" />
            <StatCard label={t('admin.testDetail.results.max')} value={pct(summary?.max_percentage)} loading={!summary} tone="success" />
            <StatCard label={t('admin.testDetail.results.min')} value={pct(summary?.min_percentage)} loading={!summary} tone="warning" />
          </div>
          <div className="toolbar">
            <SearchInput label={t('admin.testDetail.results.searchLabel')} placeholder={t('admin.testDetail.results.searchPlaceholder')} onChange={(search) => update({ search })} />
          </div>
          <DataTable
            caption={t('admin.testDetail.results.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiAward />}
                title={filters.search ? t('admin.nothingFound') : t('admin.testDetail.results.emptyTitle')}
                description={filters.search ? t('admin.retrySearch') : t('admin.testDetail.results.emptyDesc')}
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
            label={t('admin.testDetail.results.pagination')}
          />
        </>
      )}
    </section>
  );
}

export default function AdminTestDetail() {
  const { t } = useI18n();
  const { id } = useParams();
  const { data: test, error, loading, reload } = useAsync((signal) => getTest(id, { signal }), String(id));
  useDocumentTitle(test ? t('admin.testDetail.docTitle', { title: test.title }) : t('admin.testDetail.docTitleFallback'));

  const back = { to: '/admin/tests', label: t('admin.testDetail.back') };

  if (error) {
    return (
      <div className="admin-page">
        <PageHeader title={t('admin.testDetail.pageTitle')} back={back} />
        <ErrorState
          title={error.status === 404 ? t('admin.testDetail.notFound') : t('admin.testDetail.loadFailed')}
          message={error.message}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </div>
    );
  }

  if (loading || !test) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title={t('admin.testDetail.loading')} back={back} />
        <div className="card" role="status">
          <span className="sr-only">{t('admin.testDetail.loading')}</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
          <Skeleton height={14} width="80%" style={{ marginTop: 8 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <PageHeader title={test.title} back={back} description={t('admin.testDetail.readOnly')} />
      <div className="admin-section">
        <Settings test={test} />
      </div>
      <QuestionsSection testId={id} />
      <ResultsSection testId={id} />
    </div>
  );
}
