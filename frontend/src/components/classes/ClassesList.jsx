import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiEdit2, FiExternalLink, FiPlus, FiTrash2, FiUpload, FiUsers } from 'react-icons/fi';
import { deleteClass, listClasses } from '../../api/classes';
import { listUsers } from '../../api/users';
import { Button, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import BulkStudentsModal from '../users/BulkStudentsModal';
import ClassFormModal from './ClassFormModal';
import '../../pages/admin/Admin.css';
import './Classes.css';

const DEFAULT_FILTERS = { search: '', owner: '', ordering: 'name', page: 1, pageSize: 20 };

/**
 * Sinflar ro'yxati (teacher: o'z sinflari + yaratish; admin: hammasi + egasi filtri, yaratishsiz).
 * Filtrlar URL'da (`?search=&owner=&ordering=&page=&page_size=`). O'chirish — ConfirmModal, 409 `class_in_use` xabari dialog ichida.
 * @param {{ mode: 'teacher' | 'admin' }} props
 */
export default function ClassesList({ mode }) {
  const isAdmin = mode === 'admin';
  const base = isAdmin ? '/admin/classes' : '/teacher/classes';
  useDocumentTitle('Sinflar');
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [formFor, setFormFor] = useState(undefined); // undefined = yopiq, null = yangi, obyekt = tahrirlash
  const [deleting, setDeleting] = useState(null);
  const [importing, setImporting] = useState(false); // fayldan ommaviy yaratish (faqat teacher; admin uchun /admin/users va sinf tafsiloti)

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    ordering: filters.ordering,
    owner: isAdmin ? filters.owner : '',
  };
  const { data, error, loading, reload } = useAsync((signal) => listClasses(params, { signal }), JSON.stringify(params));

  const ownersState = useAsync(
    (signal) => (isAdmin ? listUsers({ role: 'teacher', page_size: 200, ordering: 'username' }, { signal }) : Promise.resolve(null)),
    `class-owners:${isAdmin}`,
  );
  const ownerOptions = useMemo(
    () => [
      { value: '', label: "Barcha o'qituvchilar" },
      ...(ownersState.data?.results ?? []).map((u) => ({ value: String(u.id), label: `${`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username} (@${u.username})` })),
    ],
    [ownersState.data],
  );

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || (isAdmin && filters.owner));

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const onSaved = (saved, wasEdit) => {
    setFormFor(undefined);
    toast.success(wasEdit ? `"${saved.name}" saqlandi` : `"${saved.name}" sinfi yaratildi`);
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    try {
      await deleteClass(target.id);
    } catch (err) {
      if (err?.response?.status === 409) toast.error("Sinf o'chirilmadi: u testga tayinlangan");
      throw err;
    }
    setDeleting(null);
    toast.success(`"${target.name}" sinfi o'chirildi`);
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'name',
      header: 'Sinf',
      sortable: true,
      className: 'wrap',
      render: (c) => (
        <>
          <Link to={`${base}/${c.id}`} className="cell-title cell-wrap">
            {c.name}
          </Link>
          {c.description && <span className="cell-sub cell-wrap">{c.description}</span>}
        </>
      ),
    },
    ...(isAdmin ? [{ key: 'owner_name', header: "O'qituvchi", className: 'wrap', render: (c) => <span className="cell-wrap">{c.owner_name}</span> }] : []),
    { key: 'students_count', header: "O'quvchilar", sortable: true, className: 'is-num', render: (c) => c.students_count ?? 0 },
    { key: 'tests_count', header: 'Testlar', className: 'is-num', render: (c) => c.tests_count ?? 0 },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (c) => formatDate(c.created_at) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (c) => (
        <div className="row-actions">
          <Link to={`${base}/${c.id}`} className="btn btn--secondary btn--sm" aria-label={`Ochish: ${c.name}`}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">Ochish</span>
          </Link>
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(c)} aria-label={`Tahrirlash: ${c.name}`}>
            Tahrirlash
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(c)} aria-label={`O'chirish: ${c.name}`}>
            O&apos;chirish
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title="Sinflar"
        description={
          isAdmin
            ? "Tizimdagi barcha sinflar (guruhlar): o'qituvchi, o'quvchilar va testlar soni."
            : "Sinflar (guruhlar) yarating, o'quvchilarni qo'shing va testlarni faqat tanlangan sinflarga oching."
        }
        actions={
          !isAdmin && (
            <div className="class-section__actions">
              <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImporting(true)}>
                O&apos;quvchilarni fayldan yaratish
              </Button>
              <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
                Yangi sinf
              </Button>
            </div>
          )
        }
      />

      <div className="toolbar">
        <SearchInput label="Sinfni qidirish" placeholder="Nomi yoki tavsif…" value={filters.search} onChange={(search) => update({ search })} />
        {isAdmin && <Select label="O'qituvchi bo'yicha" hideLabel value={filters.owner} onChange={(owner) => update({ owner })} options={ownerOptions} />}
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={isAdmin ? 'Barcha sinflar' : 'Mening sinflarim'}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(c) => navigate(`${base}/${c.id}`)}
            emptyContent={
              hasFilters ? (
                <EmptyState icon={<FiUsers />} title="Hech narsa topilmadi" description="Qidiruv yoki filtrni o'zgartirib ko'ring." />
              ) : isAdmin ? (
                <EmptyState icon={<FiUsers />} title="Hozircha sinflar yo'q" description="O'qituvchilar sinf yaratgach, ular shu yerda ko'rinadi." />
              ) : (
                <EmptyState
                  icon={<FiUsers />}
                  title="Birinchi sinfingizni yarating"
                  description="Sinf — o'quvchilar guruhi (masalan, 9-A). Testni faqat tanlangan sinflarga ochish va natijalarni sinf bo'yicha ko'rish mumkin."
                  action={
                    <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
                      Yangi sinf
                    </Button>
                  }
                />
              )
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

      {formFor !== undefined && <ClassFormModal key={formFor?.id ?? 'new'} schoolClass={formFor} onClose={() => setFormFor(undefined)} onSaved={onSaved} />}
      {importing && <BulkStudentsModal onClose={() => setImporting(false)} onDone={reload} />}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title="Sinfni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>
              <strong>{deleting.name}</strong> sinfi o&apos;chiriladi: {deleting.students_count ?? 0} ta o&apos;quvchining a&apos;zoligi va testlarga tayinlashlar
              uziladi. O&apos;quvchilar akkauntlari o&apos;chmaydi. Amalni qaytarib bo&apos;lmaydi.
            </p>
            <p>Agar sinf tugallanmagan testning yagona sinfi bo&apos;lsa, o&apos;chirib bo&apos;lmaydi.</p>
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
