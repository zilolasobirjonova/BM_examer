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
import { useI18n } from '../../i18n';
import { extractApiError, parseApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import './Admin.css';

const FORM_FIELDS = ['name', 'description', 'icon'];

function SubjectFormModal({ subject, onClose, onSaved }) {
  const { t } = useI18n();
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
      setErrors({ name: t('admin.subjects.form.nameRequired') });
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
      title={isEdit ? t('admin.subjects.form.editTitle') : t('admin.subjects.form.newTitle')}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="subject-form" loading={saving}>
            {t('common.save')}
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
        <Input className="span-2" label={t('admin.subjects.form.name')} required value={values.name} onChange={set('name')} error={errors.name} maxLength={100} autoComplete="off" />
        <Textarea className="span-2" label={t('admin.subjects.form.description')} value={values.description} onChange={set('description')} error={errors.description} />
        <Input
          className="span-2"
          label={t('admin.subjects.form.icon')}
          value={values.icon}
          onChange={set('icon')}
          error={errors.icon}
          maxLength={50}
          hint={t('admin.subjects.form.iconHint')}
          autoComplete="off"
        />
      </form>
    </Modal>
  );
}

const DEFAULT_FILTERS = { search: '', ordering: 'name', page: 1, pageSize: 20 };

/**
 * Fanlar. Admin: qo'shish/tahrirlash/o'chirish. `readOnly` (o'qituvchi sahifasi): faqat ko'rish va qidirish,
 * yozuv tugmalari yo'q ("sinflar va fanlarni faqat administrator boshqaradi" izohi).
 */
export default function AdminSubjects({ readOnly = false }) {
  const { t, tx } = useI18n();
  useDocumentTitle(t('admin.subjects.docTitle'));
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
    toast.success(wasEdit ? t('admin.subjects.saved', { name: saved.name }) : t('admin.subjects.added', { name: saved.name }));
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    try {
      await deleteSubject(target.id);
    } catch (err) {
      // subject_in_use (409) matni modal ichida ko'rsatiladi (ConfirmModal catch qiladi); toast ham beramiz.
      if (err?.response?.status === 409) toast.error(t('admin.subjects.deleteBlocked'));
      throw err;
    }
    setDeleting(null);
    toast.success(t('admin.subjects.deleted', { name: target.name }));
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    { key: 'icon', header: t('admin.subjects.colIcon'), render: (s) => (s.icon ? <span aria-hidden="true">{s.icon}</span> : <span className="cell-muted">—</span>) },
    { key: 'name', header: t('admin.subjects.colName'), sortable: true, render: (s) => <span className="cell-title">{s.name}</span> },
    { key: 'description', header: t('admin.subjects.colDescription'), className: 'wrap', render: (s) => s.description || <span className="cell-muted">—</span> },
    { key: 'tests_count', header: t('admin.subjects.colTests'), className: 'is-num', render: (s) => s.tests_count ?? 0 },
    { key: 'created_at', header: t('admin.subjects.colCreated'), sortable: true, render: (s) => formatDate(s.created_at) },
    ...(readOnly ? [] : [{
      key: 'actions',
      header: t('admin.subjects.colActions'),
      hideHeader: true,
      render: (s) => (
        <div className="row-actions">
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(s)} aria-label={t('admin.subjects.editAria', { name: s.name })}>
            {t('admin.edit')}
          </Button>
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(s)} aria-label={t('admin.subjects.deleteAria', { name: s.name })}>
            {t('admin.delete')}
          </Button>
        </div>
      ),
    }]),
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title={t('admin.subjects.title')}
        description={t('admin.subjects.description')}
        actions={
          readOnly ? undefined : (
            <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
              {t('admin.subjects.add')}
            </Button>
          )
        }
      />
      {readOnly && (
        <p className="class-auto-note" role="note">
          {t('classes.readOnlyNote')}
        </p>
      )}

      <div className="toolbar">
        <SearchInput label={t('admin.subjects.searchLabel')} placeholder={t('admin.subjects.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={t('admin.subjects.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiBookOpen />}
                title={filters.search ? t('admin.nothingFound') : t('admin.subjects.emptyTitle')}
                description={filters.search ? t('admin.retrySearch') : readOnly ? t('admin.subjects.emptyDescReadonly') : t('admin.subjects.emptyDesc')}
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
        title={t('admin.subjects.confirm.title')}
        confirmLabel={t('admin.subjects.confirm.confirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={extractApiError}
      >
        {deleting && (
          <>
            <p>{tx('admin.subjects.confirm.body', { name: <strong>{deleting.name}</strong> })}</p>
            {deleting.tests_count > 0 && <p>{t('admin.subjects.confirm.inUse', { count: Number(deleting.tests_count) })}</p>}
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
