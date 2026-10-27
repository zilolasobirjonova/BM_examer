import { Link, useNavigate } from 'react-router-dom';
import { FiBarChart2, FiClipboard, FiPlus } from 'react-icons/fi';
import { listTests } from '../../api/tests';
import { Badge, CopyButton, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useT } from '../../i18n';
import { formatDate } from '../../utils/formatDate';
import { STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

const DEFAULT_FILTERS = { search: '', status: '', ordering: '-created_at', page: 1, pageSize: 20 };

/** /teacher/results: o'z testlari va ularning natijalariga kirish (tafsilot: /teacher/tests/:id?tab=results). */
export default function TeacherResults() {
  const t = useT();
  useDocumentTitle(t('teacher.common.results'));
  const STATUS_FILTER = [{ value: '', label: t('teacher.tests.allStatuses') }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, status: filters.status, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => listTests(params, { signal }), JSON.stringify(params));
  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.status);
  const resultsPath = (row) => `/teacher/tests/${row.id}?tab=results`;

  const columns = [
    {
      key: 'title',
      header: t('teacher.common.name'),
      sortable: true,
      className: 'wrap',
      render: (row) => (
        <Link to={`/teacher/tests/${row.id}`} className="cell-title">
          {row.title}
        </Link>
      ),
    },
    {
      key: 'test_code',
      header: t('teacher.common.code'),
      render: (row) => (
        <span className="code-cell">
          <span className="cell-mono">{row.test_code}</span>
          <CopyButton text={row.test_code} size="sm" iconOnly ariaLabel={t('teacher.common.copyCodeAria', { code: row.test_code })} successMessage={t('teacher.common.codeCopied', { code: row.test_code })} />
        </span>
      ),
    },
    { key: 'status', header: t('teacher.common.status'), render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{label(STATUS_LABELS, row.status)}</Badge> },
    {
      key: 'attempts_count',
      header: t('teacher.common.attempts'),
      className: 'is-num',
      render: (row) => ((row.attempts_count ?? 0) > 0 ? row.attempts_count : <Badge variant="neutral">{t('teacher.resultsList.noAttempts')}</Badge>),
    },
    { key: 'created_at', header: t('teacher.tests.colCreated'), sortable: true, render: (row) => formatDate(row.created_at) },
    {
      key: 'actions',
      header: t('teacher.common.actions'),
      hideHeader: true,
      render: (row) => (
        <div className="row-actions">
          <Link to={resultsPath(row)} className="btn btn--secondary btn--sm" aria-label={t('teacher.resultsList.viewAria', { title: row.title })}>
            <FiBarChart2 aria-hidden="true" />
            <span className="btn__label">{t('teacher.resultsList.view')}</span>
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader title={t('teacher.common.results')} description={t('teacher.resultsList.desc')} />
      <div className="toolbar">
        <SearchInput label={t('teacher.tests.searchLabel')} placeholder={t('teacher.tests.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        <Select label={t('teacher.tests.byStatus')} hideLabel value={filters.status} onChange={(status) => update({ status })} options={STATUS_FILTER} />
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={() => (error.status === 404 && filters.page > 1 ? update({ page: 1 }) : reload())} />
      ) : (
        <>
          <DataTable
            caption={t('teacher.resultsList.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(row) => navigate(resultsPath(row))}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? t('teacher.tests.nothingFound') : t('teacher.common.noTestsYet')}
                description={hasFilters ? t('teacher.resultsList.changeFilter') : t('teacher.resultsList.emptyHint')}
                action={
                  !hasFilters ? (
                    <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
                      <FiPlus aria-hidden="true" />
                      <span className="btn__label">{t('teacher.common.newTest')}</span>
                    </Link>
                  ) : null
                }
              />
            }
          />
          <Pagination page={filters.page} pageSize={filters.pageSize} count={count} disabled={loading} onPageChange={(page) => update({ page })} onPageSizeChange={(pageSize) => update({ pageSize })} />
        </>
      )}
    </div>
  );
}
