import { Link, useNavigate } from 'react-router-dom';
import { FiBarChart2, FiClipboard, FiPlus } from 'react-icons/fi';
import { listTests } from '../../api/tests';
import { Badge, CopyButton, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { formatDate } from '../../utils/formatDate';
import { STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

const STATUS_FILTER = [{ value: '', label: 'Barcha holatlar' }, ...Object.entries(STATUS_LABELS).map(([value, text]) => ({ value, label: text }))];
const DEFAULT_FILTERS = { search: '', status: '', ordering: '-created_at', page: 1, pageSize: 20 };

/** /teacher/results: o'z testlari va ularning natijalariga kirish (tafsilot: /teacher/tests/:id?tab=results). */
export default function TeacherResults() {
  useDocumentTitle('Natijalar');
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, status: filters.status, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => listTests(params, { signal }), JSON.stringify(params));
  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.status);
  const resultsPath = (t) => `/teacher/tests/${t.id}?tab=results`;

  const columns = [
    {
      key: 'title',
      header: 'Nomi',
      sortable: true,
      className: 'wrap',
      render: (t) => (
        <Link to={`/teacher/tests/${t.id}`} className="cell-title">
          {t.title}
        </Link>
      ),
    },
    {
      key: 'test_code',
      header: 'Kod',
      render: (t) => (
        <span className="code-cell">
          <span className="cell-mono">{t.test_code}</span>
          <CopyButton text={t.test_code} size="sm" iconOnly ariaLabel={`Test kodini nusxalash: ${t.test_code}`} successMessage={`Test kodi nusxalandi: ${t.test_code}`} />
        </span>
      ),
    },
    { key: 'status', header: 'Holati', render: (t) => <Badge variant={STATUS_VARIANTS[t.status]}>{label(STATUS_LABELS, t.status)}</Badge> },
    {
      key: 'attempts_count',
      header: 'Urinishlar',
      className: 'is-num',
      render: (t) => ((t.attempts_count ?? 0) > 0 ? t.attempts_count : <Badge variant="neutral">Urinish yo&apos;q</Badge>),
    },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (t) => formatDate(t.created_at) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (t) => (
        <div className="row-actions">
          <Link to={resultsPath(t)} className="btn btn--secondary btn--sm" aria-label={`Natijalarni ko'rish: ${t.title}`}>
            <FiBarChart2 aria-hidden="true" />
            <span className="btn__label">Natijalarni ko&apos;rish</span>
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader title="Natijalar" description="Testni tanlang: reyting, ball taqsimoti, har bir urinish tahlili va PDF/Excel eksport." />
      <div className="toolbar">
        <SearchInput label="Testni qidirish" placeholder="Nomi yoki kodi (BM-…)" value={filters.search} onChange={(search) => update({ search })} />
        <Select label="Holat bo'yicha" hideLabel value={filters.status} onChange={(status) => update({ status })} options={STATUS_FILTER} />
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={() => (error.status === 404 && filters.page > 1 ? update({ page: 1 }) : reload())} />
      ) : (
        <>
          <DataTable
            caption="Testlar natijalari"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(t) => navigate(resultsPath(t))}
            emptyContent={
              <EmptyState
                icon={<FiClipboard />}
                title={hasFilters ? 'Hech narsa topilmadi' : 'Hali test yaratmagansiz'}
                description={hasFilters ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Natijalar test yaratib, o'quvchilar yechgandan keyin shu yerda paydo bo'ladi."}
                action={
                  !hasFilters ? (
                    <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
                      <FiPlus aria-hidden="true" />
                      <span className="btn__label">Yangi test</span>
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
