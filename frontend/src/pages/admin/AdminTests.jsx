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
import { useT } from '../../i18n';
import { formatDate } from '../../utils/formatDate';
import { DIFFICULTY_LABELS, DIFFICULTY_VARIANTS, STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import './Admin.css';

const DEFAULT_FILTERS = { search: '', status: '', subject: '', difficulty: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function AdminTests() {
  const t = useT();
  useDocumentTitle(t('admin.tests.docTitle'));
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);

  // Yorliqlar (STATUS_LABELS...) joriy tilda o'qiladi, shuning uchun filtr ro'yxatlari render ichida quriladi.
  const statusFilter = [{ value: '', label: t('admin.tests.allStatuses') }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
  const difficultyFilter = [
    { value: '', label: t('admin.tests.allDifficulties') },
    ...Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text })),
  ];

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
    () => [{ value: '', label: t('admin.tests.allSubjects') }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data, t],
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
      header: t('admin.tests.colTitle'),
      sortable: true,
      className: 'wrap',
      render: (row) => (
        <Link to={`/admin/tests/${row.id}`} className="cell-title">
          {row.title}
        </Link>
      ),
    },
    { key: 'test_code', header: t('admin.tests.colCode'), render: (row) => <span className="cell-mono">{row.test_code}</span> },
    { key: 'subject_name', header: t('admin.tests.colSubject'), className: 'wrap' },
    { key: 'created_by_name', header: t('admin.tests.colTeacher'), render: (row) => `@${row.created_by_name}` },
    {
      key: 'grade_levels',
      header: t('admin.tests.colGrades'),
      className: 'wrap',
      render: (row) => (row.grade_levels?.length ? <TestGradesBadge levels={row.grade_levels} /> : <span className="cell-sub">{t('admin.tests.allGrades')}</span>),
    },
    {
      key: 'language',
      header: t('admin.tests.colLanguage'),
      className: 'wrap',
      render: (row) =>
        row.language ? (
          <>
            <OlympiadBadge test={row} /> <TestLanguageBadge language={row.language} level={row.language_level} />
          </>
        ) : (
          <OlympiadBadge test={row} />
        ),
    },
    { key: 'status', header: t('admin.tests.colStatus'), render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{label(STATUS_LABELS, row.status)}</Badge> },
    {
      key: 'difficulty',
      header: t('admin.tests.colDifficulty'),
      render: (row) => <Badge variant={DIFFICULTY_VARIANTS[row.difficulty]}>{label(DIFFICULTY_LABELS, row.difficulty)}</Badge>,
    },
    {
      key: 'duration_minutes',
      header: t('admin.tests.colDuration'),
      sortable: true,
      className: 'is-num',
      render: (row) => t('admin.tests.minutesShort', { n: row.duration_minutes }),
    },
    { key: 'questions_count', header: t('admin.tests.colQuestions'), className: 'is-num', render: (row) => row.questions_count ?? 0 },
    { key: 'created_at', header: t('admin.tests.colCreated'), sortable: true, render: (row) => formatDate(row.created_at) },
  ];

  return (
    <div className="admin-page">
      <PageHeader title={t('admin.tests.title')} description={t('admin.tests.description')} />

      <div className="toolbar">
        <SearchInput
          label={t('admin.tests.searchLabel')}
          placeholder={t('admin.tests.searchPlaceholder')}
          value={filters.search}
          onChange={(search) => update({ search })}
        />
        <Select label={t('admin.tests.byStatus')} hideLabel value={filters.status} onChange={(status) => update({ status })} options={statusFilter} />
        <Select label={t('admin.tests.bySubject')} hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
        <Select
          label={t('admin.tests.byDifficulty')}
          hideLabel
          value={filters.difficulty}
          onChange={(difficulty) => update({ difficulty })}
          options={difficultyFilter}
        />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={t('admin.tests.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(row) => navigate(`/admin/tests/${row.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? t('admin.nothingFound') : t('admin.tests.emptyTitle')}
                description={hasFilters ? t('admin.changeFilters') : t('admin.tests.emptyDesc')}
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
