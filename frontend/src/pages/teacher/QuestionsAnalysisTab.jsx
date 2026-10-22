import { useMemo, useState } from 'react';
import { FiActivity, FiAlertTriangle, FiBarChart2, FiInfo, FiUsers } from 'react-icons/fi';
import { listClasses } from '../../api/classes';
import { getQuestionsStats } from '../../api/results';
import { BarChartCard } from '../../components/charts';
import { Badge, Button, DataTable, EmptyState, ErrorState, Select, Skeleton, StatCard } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useUrlFilters from '../../hooks/useUrlFilters';
import { QUESTION_TYPE_LABELS, label } from '../../utils/labels';
import { plainMathLabel } from '../../utils/plainMath';
import { DIFFICULTY_FILL, ORDERING_OPTIONS, apiOrderingOf, normalizeOrdering, orderQuestions, questionLabel } from '../../utils/questionStats';
import { formatPoints } from '../../utils/formatScore';
import './QuestionsAnalysis.css';

const DEFAULT_FILTERS = { class: '', ordering: '-error_rate' };
const CHART_LIMIT = 10;

// Qiyinlik MATN + rang + ikonka bilan beriladi (rangga tayanilmaydi). Chegaralar backend'da: >=60 qiyin, 30-60 o'rtacha, <30 oson.
const LEVEL = {
  hard: { variant: 'danger', text: 'Qiyin', hint: "60% va undan ko'p o'quvchi xato qilgan yoki javob bermagan" },
  medium: { variant: 'warning', text: "O'rtacha", hint: '30% dan 60% gacha xato yoki javobsiz' },
  easy: { variant: 'success', text: 'Oson', hint: '30% dan kam xato yoki javobsiz' },
};

function Level({ value }) {
  const l = LEVEL[value];
  if (!l) return <Badge variant="neutral">Ma&apos;lumot yo&apos;q</Badge>;
  return (
    <Badge variant={l.variant}>
      <span title={l.hint}>{l.text}</span>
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
  const list = q.wrong_choices || [];
  if (list.length === 0) return <span>—</span>;
  return (
    <details className="wchoices">
      <summary>
        Ko&apos;rsatish <span className="wchoices__n">({list.length})</span>
        <span className="sr-only">: {questionLabel(q)}-savolning eng ko&apos;p tanlangan noto&apos;g&apos;ri variantlari</span>
      </summary>
      <ul className="wchoices__list">
        {list.map((c) => (
          <li key={c.choice_id}>
            <span className="wchoices__text">{plainMathLabel(c.text) || c.text}</span> <strong>{c.count} marta</strong>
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
  const [urlFilters, update] = useUrlFilters(DEFAULT_FILTERS);
  const ordering = normalizeOrdering(urlFilters.ordering);
  const classFilter = urlFilters.class;
  const [showAll, setShowAll] = useState(false);

  const classesState = useAsync((signal) => listClasses({ page_size: 200, ordering: 'name' }, { signal }), 'analysis-class-options');
  const classOptions = useMemo(() => {
    const list = (classesState.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
    if (classFilter && !list.some((o) => o.value === classFilter)) list.push({ value: classFilter, label: `Sinf #${classFilter}` });
    return [{ value: '', label: 'Hamma sinflar' }, ...list];
  }, [classesState.data, classFilter]);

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
    name: `${questionLabel(q)}-savol`,
    value: Math.round(Number(q.error_rate ?? 0) * 10) / 10,
    fill: DIFFICULTY_FILL[q.difficulty_label] || DIFFICULTY_FILL.none,
    text: plainMathLabel(q.text) || q.text,
    level: LEVEL[q.difficulty_label]?.text || "Ma'lumot yo'q",
  }));

  const columns = [
    { key: 'order', header: '№', sortable: true, className: 'is-num', render: (q) => questionLabel(q) },
    {
      key: 'text',
      header: 'Savol',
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
    { key: 'question_type', header: 'Turi', className: 'wrap', render: (q) => label(QUESTION_TYPE_LABELS, q.question_type) },
    { key: 'error_rate', header: 'Xato %', sortable: true, render: (q) => <ErrorRate q={q} /> },
    { key: 'skipped_count', header: 'Javobsiz', className: 'is-num', render: (q) => q.skipped_count },
    { key: 'avg_points', header: "O'rtacha ball", className: 'is-num', render: (q) => `${formatPoints(q.avg_points)} / ${formatPoints(q.points)}` },
    { key: 'difficulty_label', header: 'Qiyinlik', render: (q) => <Level value={q.difficulty_label} /> },
    { key: 'wrong_choices', header: "Ko'p tanlangan noto'g'ri variantlar", className: 'wrap', render: (q) => <WrongChoices q={q} /> },
  ];

  const header = (
    <div className="results-toolbar">
      <div className="toolbar">
        {(classOptions.length > 1 || classFilter) && (
          <Select label="Sinf bo'yicha" hideLabel value={classFilter} onChange={(cls) => update({ class: cls })} options={classOptions} />
        )}
        <Select label="Tartib" hideLabel value={ordering} onChange={(o) => update({ ordering: o })} options={ORDERING_OPTIONS} />
      </div>
    </div>
  );

  return (
    <section className="admin-section" aria-label="Savollar tahlili" aria-busy={loading}>
      {error ? (
        invalidClass ? (
          <ErrorState title="Sinf filtri yaroqsiz" message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ class: '' })} retryLabel="Filtrni tozalash" />
        ) : invalidOrdering ? (
          <ErrorState title="Tartib yaroqsiz" message={`${error.message} ${error.hint || ''}`.trim()} onRetry={() => update({ ordering: '-error_rate' })} retryLabel="Tartibni tozalash" />
        ) : (
          <ErrorState message={error.status === 404 ? 'Test topilmadi.' : error.message} onRetry={error.status === 404 ? undefined : reload} />
        )
      ) : loading && !data ? (
        <div className="card" role="status">
          <span className="sr-only">Savollar tahlili yuklanmoqda…</span>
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
                title={classFilter ? "Bu sinfda tugallangan urinishlar yo'q" : 'Tahlil uchun hali ma‘lumot yo‘q'}
                description={
                  classFilter
                    ? "Boshqa sinfni tanlang yoki filtrni tozalang."
                    : "Savollar tahlili o'quvchilar testni topshirgach (tugallangan urinishlar bo'yicha) paydo bo'ladi."
                }
                action={
                  classFilter ? (
                    <Button variant="secondary" onClick={() => update({ class: '' })}>
                      Filtrni tozalash
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="kpi-grid results-summary">
                <StatCard label="Urinishlar" value={data.attempts} hint="tugallangan" icon={<FiActivity />} />
                <StatCard label="O'quvchilar" value={data.students} icon={<FiUsers />} tone="success" />
                <StatCard
                  label="Eng qiyin savol"
                  value={hardest ? `${questionLabel(hardest)}-savol · ${Math.round(hardest.error_rate * 10) / 10}%` : '—'}
                  hint="xato + javobsiz ulushi"
                  icon={<FiAlertTriangle />}
                  tone="warning"
                />
              </div>

              <div className="chart-grid chart-grid--wide">
                <BarChartCard
                  title="Savollar bo'yicha xato ulushi"
                  description={`Xato + javobsiz, % (${showAll || questions.length <= CHART_LIMIT ? `barcha ${questions.length} ta savol` : `dastlabki ${CHART_LIMIT} ta`})`}
                  layout="horizontal-bars"
                  unit="%"
                  max={100}
                  nameLabel="Savol"
                  valueLabel="Xato, %"
                  emptyText="Savollar yo'q"
                  hasData
                  data={chartData}
                  extraColumns={[
                    { key: 'level', header: 'Qiyinlik' },
                    { key: 'text', header: 'Savol matni' },
                  ]}
                />
              </div>
              {questions.length > CHART_LIMIT && (
                <div className="qa-more">
                  <Button variant="secondary" size="sm" onClick={() => setShowAll((v) => !v)} aria-pressed={showAll}>
                    {showAll ? `Faqat dastlabki ${CHART_LIMIT} tasini ko'rsatish` : `Hammasini ko'rsatish (${questions.length})`}
                  </Button>
                </div>
              )}

              <DataTable
                caption="Savollar bo'yicha tahlil jadvali"
                columns={columns}
                rows={questions}
                loading={loading}
                getRowKey={(q) => q.question_id}
                ordering={ordering === 'order' ? 'order' : ordering}
                onOrderingChange={(o) => update({ ordering: normalizeOrdering(o) })}
                emptyContent={<EmptyState compact icon={<FiBarChart2 />} title="Savollar yo'q" />}
              />
              <p className="admin-note" role="note">
                <FiInfo aria-hidden="true" />
                <span>
                  Faqat tugallangan urinishlar hisoblanadi. Xato % = (noto&apos;g&apos;ri + javobsiz) / urinishlar. Qiyinlik: 60% va undan yuqori — qiyin, 30–60% — o&apos;rtacha, 30% dan past — oson.
                  Bu o&apos;qituvchi belgilagan qiyinlik emas, o&apos;quvchilar natijasidan hisoblangan ko&apos;rsatkich.
                </span>
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
