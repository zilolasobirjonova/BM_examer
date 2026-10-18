import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiBookOpen, FiEdit2, FiPlus, FiTrash2 } from 'react-icons/fi';
import { createSubject, deleteSubject, listSubjects, updateSubject } from '../../api/subjects';
import {
  Button,
  ConfirmModal,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Textarea,
} from '../../components/common';
import useUrlFilters from '../../hooks/useUrlFilters';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { extractApiError, parseApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import './Admin.css';

const FORM_FIELDS = ['name', 'description', 'icon'];

function SubjectFormModal({ subject, onClose, onSaved }) {
  const isEdit = Boolean(subject);
  const [values, setValues] = useState({ name: subject?.name || '', description: subject?.description || '', icon: subject?.icon || '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const name = values.name.trim();
    if (!name) {
      setErrors({ name: 'Fan nomi majburiy.' });
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    const payload = { name, description: values.description.trim(), icon: values.icon.trim() };
    try {
      const saved = isEdit ? await updateSubject(subject.id, payload) : await createSubject(payload);
      onSaved(saved, isEdit);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !FORM_FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || hasUnknown) setBanner(parsed.message);
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Modal
      open
      onClose={close}
      title={isEdit ? 'Fanni tahrirlash' : "Yangi fan qo'shish"}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Bekor qilish
          </Button>
          <Button type="submit" form="subject-form" loading={saving}>
            Saqlash
          </Button>
        </>
      }
    >
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form id="subject-form" className="form-grid" onSubmit={submit} noValidate>
        <Input className="span-2" label="Nomi" required value={values.name} onChange={set('name')} error={errors.name} maxLength={100} autoComplete="off" />
        <Textarea className="span-2" label="Tavsif" value={values.description} onChange={set('description')} error={errors.description} />
        <Input
          className="span-2"
          label="Belgi (icon)"
          value={values.icon}
          onChange={set('icon')}
          error={errors.icon}
          maxLength={50}
          hint="Ixtiyoriy: emoji yoki qisqa nom, masalan 📐"
          autoComplete="off"
        />
      </form>
    </Modal>
  );
}

const DEFAULT_FILTERS = { search: '', ordering: 'name', page: 1, pageSize: 20 };

export default function AdminSubjects() {
  useDocumentTitle('Fanlar');
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [formFor, setFormFor] = useState(undefined); // undefined = yopiq, null = yangi, obyekt = tahrirlash
  const [deleting, setDeleting] = useState(null);

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering };
  const { data, error, loading, reload } = useAsync((signal) => listSubjects(params, { signal }), JSON.stringify(params));

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;

  const handleRetry = () => {
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const onSaved = (saved, wasEdit) => {
    setFormFor(undefined);
    toast.success(wasEdit ? `"${saved.name}" saqlandi` : `"${saved.name}" fani qo'shildi`);
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    try {
      await deleteSubject(target.id);
    } catch (err) {
      // subject_in_use (409) matni modal ichida ko'rsatiladi (ConfirmModal catch qiladi); toast ham beramiz.
      if (err?.response?.status === 409) toast.error("Fan o'chirilmadi: u ishlatilmoqda");
      throw err;
    }
    setDeleting(null);
    toast.success(`"${target.name}" o'chirildi`);
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    { key: 'icon', header: 'Belgi', render: (s) => (s.icon ? <span aria-hidden="true">{s.icon}</span> : <span className="cell-muted">—</span>) },
    { key: 'name', header: 'Nomi', sortable: true, render: (s) => <span className="cell-title">{s.name}</span> },
    { key: 'description', header: 'Tavsif', className: 'wrap', render: (s) => s.description || <span className="cell-muted">—</span> },
    { key: 'tests_count', header: 'Testlar', className: 'is-num', render: (s) => s.tests_count ?? 0 },
    { key: 'created_at', header: 'Yaratilgan', sortable: true, render: (s) => formatDate(s.created_at) },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (s) => (
        <div className="row-actions">
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(s)} aria-label={`Tahrirlash: ${s.name}`}>
            Tahrirlash
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(s)} aria-label={`O'chirish: ${s.name}`}>
            O&apos;chirish
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title="Fanlar"
        description="Testlar tegishli bo'ladigan fanlarni boshqarish."
        actions={
          <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
            Fan qo&apos;shish
          </Button>
        }
      />

      <div className="toolbar">
        <SearchInput label="Fanni qidirish" placeholder="Nomi yoki tavsif…" value={filters.search} onChange={(search) => update({ search })} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption="Fanlar ro'yxati"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiBookOpen />}
                title={filters.search ? 'Hech narsa topilmadi' : "Hozircha fanlar yo'q"}
                description={filters.search ? "Boshqa so'z bilan qidirib ko'ring." : "Birinchi fanni \"Fan qo'shish\" tugmasi orqali yarating."}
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

      {formFor !== undefined && <SubjectFormModal key={formFor?.id ?? 'new'} subject={formFor} onClose={() => setFormFor(undefined)} onSaved={onSaved} />}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title="Fanni o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={extractApiError}
      >
        {deleting && (
          <>
            <p>
              <strong>{deleting.name}</strong> fani o&apos;chiriladi. Amalni qaytarib bo&apos;lmaydi.
            </p>
            {deleting.tests_count > 0 && (
              <p>
                Diqqat: bu fanda {deleting.tests_count} ta test bor — testi yoki savol banki bor fanni o&apos;chirib bo&apos;lmaydi.
              </p>
            )}
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
