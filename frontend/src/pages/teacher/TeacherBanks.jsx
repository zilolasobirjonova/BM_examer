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
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import BankFormModal from './BankFormModal';
import '../admin/Admin.css';
import './Teacher.css';
import './Teacher5b.css';

const DEFAULT_FILTERS = { search: '', subject: '', ordering: '-created_at', page: 1, pageSize: 20 };

export default function TeacherBanks() {
  useDocumentTitle('Savol banki');
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [formFor, setFormFor] = useState(undefined); // undefined yopiq, null yangi, obyekt tahrirlash
  const [deleting, setDeleting] = useState(null);

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, subject: filters.subject, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => listBanks(params, { signal }), JSON.stringify(params));
  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'bank-subject-options');
  const subjectOptions = useMemo(
    () => [{ value: '', label: 'Barcha fanlar' }, ...(subjectsState.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }))],
    [subjectsState.data],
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
    toast.success(`"${target.name}" banki o'chirildi`);
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'name',
      header: 'Nomi',
      sortable: true,
      className: 'wrap',
      render: (b) => (
        <Link to={`/teacher/banks/${b.id}`} className="cell-title">
          {b.name}
        </Link>
      ),
    },
    { key: 'subject_name', header: 'Fan', className: 'wrap' },
    { key: 'questions_count', header: 'Savollar', className: 'is-num', render: (b) => b.questions_count ?? 0 },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (b) => formatDate(b.created_at) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (b) => (
        <div className="row-actions">
          <Link to={`/teacher/banks/${b.id}`} className="btn btn--secondary btn--sm" aria-label={`Ochish: ${b.name}`}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">Ochish</span>
          </Link>
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(b)} aria-label={`Tahrirlash: ${b.name}`}>
            Tahrirlash
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(b)} aria-label={`O'chirish: ${b.name}`}>
            O&apos;chirish
          </Button>
        </div>
      ),
    },
  ];

  const newButton = (
    <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
      Yangi bank
    </Button>
  );

  return (
    <div className="admin-page">
      <PageHeader title="Savol banki" description="Qayta ishlatiladigan savollar to'plamlari: bankka savol yozing yoki Excel'dan import qiling, so'ng ularni testlarga nusxalang." actions={newButton} />

      <div className="toolbar">
        <SearchInput label="Bankni qidirish" placeholder="Bank nomi…" value={filters.search} onChange={(search) => update({ search })} />
        <Select label="Fan bo'yicha" hideLabel value={filters.subject} onChange={(subject) => update({ subject })} options={subjectOptions} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption="Savol banklarim"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(b) => navigate(`/teacher/banks/${b.id}`)}
            emptyContent={
              <EmptyState
                icon={<FiDatabase />}
                title={hasFilters ? 'Hech narsa topilmadi' : "Hali savol banki yo'q"}
                description={hasFilters ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Birinchi bankni \"Yangi bank\" tugmasi orqali yarating."}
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
            toast.success(isNew ? `"${saved.name}" banki yaratildi` : 'Bank saqlandi');
            if (isNew && filters.page !== 1) update({ page: 1 });
            else reload();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title="Bankni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>
              <strong>{deleting.name}</strong> banki va undagi <strong>{deleting.questions_count ?? 0} ta savol</strong> o&apos;chiriladi. Amalni qaytarib bo&apos;lmaydi.
            </p>
            <p>Avval testlarga nusxalangan savollar o&apos;chmaydi.</p>
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
