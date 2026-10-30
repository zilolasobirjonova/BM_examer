import { useMemo, useState } from 'react';
import { FiActivity, FiAlertTriangle, FiBarChart2, FiInfo, FiUsers } from 'react-icons/fi';
import { listClasses } from '../../api/classes';
import { getQuestionsStats } from '../../api/results';
import { BarChartCard } from '../../components/charts';
import { Badge, Button, DataTable, EmptyState, ErrorState, Select, Skeleton, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useT } from '../../i18n';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { plainMathLabel } from '../../utils/plainMath';
import { DIFFICULTY_FILL, ORDERING_OPTIONS, apiOrderingOf, normalizeOrdering, orderQuestions, questionLabel } from '../../utils/questionStats';
import { formatPoints } from '../../utils/formatScore';
import './QuestionsAnalysis.css';

const DEFAULT_FILTERS = { class: '', ordering: '-error_rate' };
const CHART_LIMIT = 10;

// Qiyinlik MATN + rang + ikonka bilan beriladi (rangga tayanilmaydi). Chegaralar backend'da: >=60 qiyin, 30-60 o'rtacha, <30 oson.
const LEVEL_VARIANTS = { hard: 'danger', medium: 'warning', easy: 'success' };

function Level({ value }) {
  const t = useT();
  const variant = LEVEL_VARIANTS[value];
  if (!variant) return <Badge variant="neutral">{t('questions.analysis.noData')}</Badge>;
  return (
    <Badge variant={variant}>
      <span title={t(`questions.analysis.level.${value}Hint`)}>{t(`questions.analysis.level.${value}`)}</span>
    </Badge>
  );
}

function ErrorRate({ q }) {
  if (q.error_rate == null) return <span>—</span>;
  const pct = Math.min(100, Math.max(0, Number(q.error_rate)));
  return (
    <span className={`erate erate--${q.difficulty_label || 'none'}`}>
      <span className="erate__text">{`${Math.round(pct * 10) / 10}%`}</span>
      <span className="erate__track" aria-hidden="true">
        <span className="erate__fill" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

function WrongChoices({ q }) {
  const t = useT();
  const texts = q.question_type === 'short_answer' ? (q.wrong_texts || []).map((w) => ({ key: w.text, text: w.text, count: w.count })) : null;
  const list = texts || (q.wrong_choices || []).map((c) => ({ key: c.choice_id, text: plainMathLabel(c.text) || c.text, count: c.count }));
  if (list.length === 0) return <span>—</span>;
  return (
    <details className="wchoices">
      <summary>
        {t('questions.analysis.show')} <span className="wchoices__n">({list.length})</span>
        <span className="sr-only">: {t('questions.analysis.wrongChoicesOf', { n: questionLabel(q) })}</span>
      </summary>
      <ul className="wchoices__list">
        {list.map((c) => (
          <li key={c.key}>
            <span className="wchoices__text">{c.text}</span> <strong>{t('teacher.common.times', { count: c.count })}</strong>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * "Savollar tahlili" tabi: tugallangan urinishlar bo'yicha har savolning xato/javobsiz ulushi.
 * Filtrlar URL'da (`?tab=analysis&class=&ordering=`). Grafik: ordering bo'yicha dastlabki 10 ta savol (+ "hammasini ko'rsatish").
 * `-order` (oxiridan boshlab) backend'da yo'q: `order` so'raladi va mijozda teskari qilinadi.
 */
export default function QuestionsAnalysisTab({ test }) {
  const t = useT();
  const [urlFilters, update] = useUrlFilters(DEFAULT_FILTERS);
  const ordering = normalizeOrdering(urlFilters.ordering);
  const classFilter = urlFilters.class;
  const [showAll, setShowAll] = useState(false);

  const classesState = useAsync((signal) => listClasses({ page_size: 200, ordering: 'name' }, { signal }), 'analysis-class-options');
  const classOptions = useMemo(() => {
    const list = (classesState.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
    if (classFilter && !list.some((o) => o.value === classFilter)) list.push({ value: classFilter, label: t('teacher.results.classFallback', { id: classFilter }) });
    return [{ value: '', label: t('teacher.results.allClasses') }, ...list];
  }, [classesState.data, classFilter, t]);

  const params = { class: classFilter || undefined, ordering: apiOrderingOf(ordering) };
  const { data, error, loading, reload } = useAsync((signal) => getQuestionsStats(test.id, params, { signal }), JSON.stringify([test.id, params]));

  const questions = useMemo(() => orderQuestions(data?.questions ?? [], ordering), [data, ordering]);
  const hardest = useMemo(() => {
    let best = null;
    for (const q of data?.questions ?? []) {
      if (q.error_rate != null && (best == null || q.error_rate > best.error_rate)) best = q;
    }
    return best;
  }, [data]);

  const invalidClass = error?.code === 'invalid_class';
  const invalidOrdering = error?.code === 'invalid_ordering';
  const attempts = data?.attempts ?? 0;
  const noAttempts = Boolean(data) && attempts === 0;

  const chartQuestions = showAll ? questions : questions.slice(0, CHART_LIMIT);
  const chartData = chartQuestions.map((q) => ({
    id: q.question_id,
    name: t('results.review.questionNo', { n: questionLabel(q) }),
    value: Math.round(Number(q.error_rate ?? 0) * 10) / 10,
    fill: DIFFICULTY_FILL[q.difficulty_label] || DIFFICULTY_FILL.none,
    text: plainMathLabel(q.text) || q.text,
    level: LEVEL_VARIANTS[q.difficulty_label] ? t(`questions.analysis.level.${q.difficulty_label}`) : t('questions.analysis.noData'),
  }));

  const columns = [
    { key: 'order', header: '№', sortable: true, className: 'is-num', render: (q) => questionLabel(q) },
    {
      key: 'text',
      header: t('questions.analysis.colQuestion'),
      className: 'wrap',
      render: (q) => {
        const full = plainMathLabel(q.text) || q.text;
        return (
          <span className="qa-text" title={full}>
            {full}
          </span>
        );
      },
    },
    { key: 'question_type', header: t('questions.analysis.colType'), className: 'wrap', render: (q) => label(QUESTION_TYPE_LABELS, q.question_type) },
    { key: 'error_rate', header: t('questions.analysis.colErrorRate'), sortable: true, render: (q) => <ErrorRate q={q} /> },
    { key: 'skipped_count', header: t('questions.analysis.colSkipped'), className: 'is-num', render: (q) => q.skipped_count },
    { key: 'avg_points', header: t('questions.analysis.colAvgPoints'), className: 'is-num', render: (q) => `${formatPoints(q.avg_points)} / ${formatPoints(q.points)}` },
    { key: 'difficulty_label', header: t('teacher.common.difficulty'), render: (q) => <Level value={q.difficulty_label} /> },
    { key: 'wrong_choices', header: t('questions.analysis.colWrongChoices'), className: 'wrap', render: (q) => <WrongChoices q={q} /> },
  ];

  const header = (
    <div className="results-toolbar">
      <div className="toolbar">
        {(classOptions.length > 1 || classFilter) && (
          <Select label={t('teacher.results.byClass')} hideLabel value={classFilter} onChange={(cls) => update({ class: cls })} options={classOptions} />
        )}
        <Select label={t('questions.analysis.order')} hideLabel value={ordering} onChange={(o) => update({ ordering: o })} options={ORDERING_OPTIONS} />
      </div>
    </div>
  );

  return (
    <section className="admin-section" aria-label={t('teacher.detail.tabAnalysis')} aria-busy={loading}>
      {error ? (
        invalidClass ? (
          <ErrorState title={t('teacher.results.invalidClass')} message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ class: '' })} retryLabel={t('teacher.results.clearFilter')} />
        ) : invalidOrdering ? (
          <ErrorState title={t('questions.analysis.invalidOrdering')} message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ ordering: '-error_rate' })} retryLabel={t('questions.analysis.clearOrdering')} />
        ) : (
          <ErrorState message={error.status === 404 ? t('questions.analysis.testNotFound') : error.message} onRetry={error.status === 404 ? undefined : reload} />
        )
      ) : loading && !data ? (
        <div className="card" role="status">
          <span className="sr-only">{t('questions.analysis.loading')}</span>
          <Skeleton height={18} width="50%" />
          <Skeleton height={120} style={{ marginTop: 14 }} radius="12px" />
          <Skeleton height={14} width="70%" style={{ marginTop: 14 }} />
        </div>
      ) : (
        <>
          {header}
          {noAttempts ? (
            <div className="card">
              <EmptyState
                icon={<FiBarChart2 />}
                title={classFilter ? t('questions.analysis.noClassAttempts') : t('questions.analysis.noDataYet')}
                description={
                  classFilter
                    ? t('questions.analysis.pickOther')
                    : t('questions.analysis.appearsAfter')
                }
                action={
                  classFilter ? (
                    <Button variant="secondary" onClick={() => update({ class: '' })}>
                      {t('teacher.results.clearFilter')}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="kpi-grid results-summary">
                <StatCard label={t('teacher.common.attempts')} value={data.attempts} hint={t('teacher.dashboard.kpi.attemptsHint')} icon={<FiActivity />} />
                <StatCard label={t('teacher.dashboard.kpi.students')} value={data.students} icon={<FiUsers />} tone="success" />
                <StatCard
                  label={t('questions.analysis.hardest')}
                  value={hardest ? `${t('results.review.questionNo', { n: questionLabel(hardest) })} · ${Math.round(hardest.error_rate * 10) / 10}%` : '—'}
                  hint={t('questions.analysis.hardestHint')}
                  icon={<FiAlertTriangle />}
                  tone="warning"
                />
              </div>

              <div className="chart-grid chart-grid--wide">
                <BarChartCard
                  title={t('questions.analysis.chartTitle')}
                  description={t('questions.analysis.chartDesc', { scope: showAll || questions.length <= CHART_LIMIT ? t('questions.analysis.scopeAll', { n: questions.length }) : t('questions.analysis.scopeFirst', { n: CHART_LIMIT }) })}
                  layout="horizontal-bars"
                  unit="%"
                  max={100}
                  nameLabel={t('questions.analysis.colQuestion')}
                  valueLabel={t('questions.analysis.errorPct')}
                  emptyText={t('questions.analysis.none')}
                  hasData
                  data={chartData}
                  extraColumns={[
                    { key: 'level', header: t('teacher.common.difficulty') },
                    { key: 'text', header: t('questions.analysis.questionText') },
                  ]}
                />
              </div>
              {questions.length > CHART_LIMIT && (
                <div className="qa-more">
                  <Button variant="secondary" size="sm" onClick={() => setShowAll((v) => !v)} aria-pressed={showAll}>
                    {showAll ? t('questions.analysis.showFirst', { n: CHART_LIMIT }) : t('questions.analysis.showAll', { n: questions.length })}
                  </Button>
                </div>
              )}

              <DataTable
                caption={t('questions.analysis.caption')}
                columns={columns}
                rows={questions}
                loading={loading}
                getRowKey={(q) => q.question_id}
                ordering={ordering === 'order' ? 'order' : ordering}
                onOrderingChange={(o) => update({ ordering: normalizeOrdering(o) })}
                emptyContent={<EmptyState compact icon={<FiBarChart2 />} title={t('questions.analysis.none')} />}
              />
              <p className="admin-note" role="note">
                <FiInfo aria-hidden="true" />
                <span>{t('questions.analysis.note')}</span>
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
