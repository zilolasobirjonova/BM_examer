import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiDatabase, FiEdit2, FiExternalLink, FiPlus, FiTrash2 } from 'react-icons/fi';
import { deleteBank, listBanks } from '../../api/banks';
import { listSubjects } from '../../api/subjects';
import { Button, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useI18n } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import BankFormModal from './BankFormModal';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

const DEFAULT_FILTERS = { search: '', subject: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function TeacherBanks() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('teacher.dashboard.bank'));
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [formFor, setFormFor] = useState(undefined); // undefined yopiq, null yangi, obyekt tahrirlash
  const [deleting, setDeleting] = useState(null);

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, subject: filters.subject, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => listBanks(params, { signal }), JSON.stringify(params));
  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'bank-subject-options');
  const subjectOptions = useMemo(
    () => [{ value: '', label: t('teacher.tests.allSubjects') }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data, t],
  );

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.subject);

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    await deleteBank(target.id);
    setDeleting(null);
    toast.success(t('teacher.banks.deleted', { name: target.name }));
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'name',
      header: t('teacher.common.name'),
      sortable: true,
      className: 'wrap',
      render: (row) => (
        <Link to={`/teacher/banks/${row.id}`} className="cell-title">
          {row.name}
        </Link>
      ),
    },
    { key: 'subject_name', header: t('teacher.common.subject'), className: 'wrap' },
    { key: 'questions_count', header: t('teacher.common.questions'), className: 'is-num', render: (row) => row.questions_count ?? 0 },
    { key: 'created_at', header: t('teacher.tests.colCreated'), sortable: true, render: (row) => formatDate(row.created_at) },
    {
      key: 'actions',
      header: t('teacher.common.actions'),
      hideHeader: true,
      render: (row) => (
        <div className="row-actions">
          <Link to={`/teacher/banks/${row.id}`} className="btn btn--secondary btn--sm" aria-label={t('teacher.banks.openAria', { name: row.name })}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">{t('teacher.common.open')}</span>
          </Link>
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(row)} aria-label={t('teacher.banks.editAria', { name: row.name })}>
            {t('questions.card.edit')}
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(row)} aria-label={t('teacher.banks.deleteAria', { name: row.name })}>
            {t('teacher.common.delete')}
          </Button>
        </div>
      ),
    },
  ];

  const newButton = (
    <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
      {t('teacher.banks.newBank')}
    </Button>
  );

  return (
    <div className="admin-page">
      <PageHeader title={t('teacher.dashboard.bank')} description={t('teacher.banks.desc')} actions={newButton} />

      <div className="toolbar">
        <SearchInput label={t('teacher.banks.searchLabel')} placeholder={t('teacher.banks.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        <Select label={t('teacher.tests.bySubject')} hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={t('teacher.banks.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(b) => navigate(`/teacher/banks/${b.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiDatabase />}
                title={hasFilters ? t('teacher.tests.nothingFound') : t('teacher.banks.empty')}
                description={hasFilters ? t('teacher.resultsList.changeFilter') : t('teacher.banks.emptyHint')}
                action={!hasFilters ? newButton : null}
              />
            }
          />
          <Pagination page={filters.page} pageSize={filters.pageSize} count={count} disabled={loading} onPageChange={(page) => update({ page })} onPageSizeChange={(pageSize) => update({ pageSize })} />
        </>
      )}

      {formFor !== undefined && (
        <BankFormModal
          key={formFor?.id ?? 'new'}
          bank={formFor}
          onClose={() => setFormFor(undefined)}
          onSaved={(saved) => {
            const isNew = formFor === null;
            setFormFor(undefined);
            toast.success(isNew ? t('teacher.banks.created', { name: saved.name }) : t('teacher.banks.saved'));
            if (isNew && filters.page !== 1) update({ page: 1 });
            else reload();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title={t('teacher.banks.deleteTitle')}
        confirmLabel={t('teacher.tests.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>
              {tx('teacher.banks.deleteBody', {
                name: <strong>{deleting.name}</strong>,
                questions: <strong>{t('teacher.detail.questionsCount', { count: deleting.questions_count ?? 0 })}</strong>,
              })}
            </p>
            <p>{t('teacher.banks.deleteNote')}</p>
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
