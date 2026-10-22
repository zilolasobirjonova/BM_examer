import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiClipboard } from 'react-icons/fi';
import { listSubjects } from '../../api/subjects';
import { listTests } from '../../api/tests';
import { Badge, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../../components/common';
import { TestGradesBadge } from '../../components/grades/GradeBadge';
import { OlympiadBadge, TestLanguageBadge } from '../../components/language/LanguageBadge';
import useAsync from '../../hooks/useAsync';
import useUrlFilters from '../../hooks/useUrlFilters';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { formatDate } from '../../utils/formatDate';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import './Admin.css';

const STATUS_FILTER = [{ value: '', label: 'Barcha holatlar' }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
const DIFFICULTY_FILTER = [{ value: '', label: 'Barcha qiyinliklar' }, ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }))];

const DEFAULT_FILTERS = { search: '', status: '', subject: '', difficulty: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function AdminTests() {
  useDocumentTitle('Testlar monitoringi');
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    status: filters.status,
    subject: filters.subject,
    difficulty: filters.difficulty,
    ordering: filters.ordering,
  };
  const { data, error, loading, reload } = useAsync((signal) => listTests(params, { signal }), JSON.stringify(params));

  // Fanlar filtri uchun (xato bo'lsa filtr shunchaki "Barcha fanlar" bilan qoladi).
  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'subject-options');
  const subjectOptions = useMemo(
    () => [{ value: '', label: 'Barcha fanlar' }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data],
  );

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.status || filters.subject || filters.difficulty);

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const columns = [
    {
      key: 'title',
      header: 'Nomi',
      sortable: true,
      className: 'wrap',
      render: (t) => (
        <Link to={`/admin/tests/${t.id}`} className="cell-title">
          {t.title}
        </Link>
      ),
    },
    { key: 'test_code', header: 'Kod', render: (t) => <span className="cell-mono">{t.test_code}</span> },
    { key: 'subject_name', header: 'Fan', className: 'wrap' },
    { key: 'created_by_name', header: "O'qituvchi", render: (t) => `@${t.created_by_name}` },
    { key: 'grade_levels', header: 'Darajalar', className: 'wrap', render: (t) => (t.grade_levels?.length ? <TestGradesBadge levels={t.grade_levels} /> : <span className="cell-sub">Barcha sinflar</span>) },
    { key: 'language', header: 'Til', className: 'wrap', render: (t) => (t.language ? <><OlympiadBadge test={t} /> <TestLanguageBadge language={t.language} level={t.language_level} /></> : <OlympiadBadge test={t} />) },
    { key: 'status', header: 'Holati', render: (t) => <Badge variant={STATUS_VARIANTS[t.status]}>{label(STATUS_LABELS, t.status)}</Badge> },
    { key: 'difficulty', header: 'Qiyinlik', render: (t) => <Badge variant={DIFFICULTY_VARIANTS[t.difficulty]}>{label(DIFFICULTY_LABELS, t.difficulty)}</Badge> },
    { key: 'duration_minutes', header: 'Davomiyligi', sortable: true, className: 'is-num', render: (t) => `${t.duration_minutes} daq` },
    { key: 'questions_count', header: 'Savollar', className: 'is-num', render: (t) => t.questions_count ?? 0 },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (t) => formatDate(t.created_at) },
  ];

  return (
    <div className="admin-page">
      <PageHeader title="Testlar monitoringi" description="Tizimdagi barcha testlar (faqat ko'rish). Batafsil ma'lumot uchun testni tanlang." />

      <div className="toolbar">
        <SearchInput label="Testni qidirish" placeholder="Nomi yoki kodi (BM-…)" value={filters.search} onChange={(search) => update({ search })} />
        <Select label="Holat bo'yicha" hideLabel value={filters.status} onChange={(status) => update({ status })} options={STATUS_FILTER} />
        <Select label="Fan bo'yicha" hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
        <Select label="Qiyinlik bo'yicha" hideLabel value={filters.difficulty} onChange={(difficulty) => update({ difficulty })} options={DIFFICULTY_FILTER} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption="Testlar ro'yxati"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(t) => navigate(`/admin/tests/${t.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? 'Hech narsa topilmadi' : "Hozircha testlar yo'q"}
                description={hasFilters ? "Qidiruv yoki filtrlarni o'zgartirib ko'ring." : "O'qituvchilar test yaratgach, ular shu yerda ko'rinadi."}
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
          />
        </>
      )}
    </div>
  );
}
