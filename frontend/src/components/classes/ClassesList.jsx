import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiEdit2, FiExternalLink, FiPlus, FiTrash2, FiUpload, FiUsers } from 'react-icons/fi';
import { deleteClass, listClasses } from '../../api/classes';
import { listUsers } from '../../api/users';
import { Badge, Button, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select } from '../common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useI18n } from '../../i18n';
import { errorWithHint } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import BulkStudentsModal from '../users/BulkStudentsModal';
import ClassFormModal from './ClassFormModal';
import '../../pages/admin/Admin.css';
import './Classes.css';

const DEFAULT_FILTERS = { search: '', owner: '', ordering: 'name', page: 1, pageSize: 20 };

/**
 * Sinflar ro'yxati. Admin: hamma sinflar + egasi filtri + yaratish/tahrirlash/o'chirish/fayldan import (faqat admin yozadi).
 * Teacher: HAMMA sinflar, FAQAT O'QISH (yozuv tugmalari yo'q, "sinflarni faqat administrator boshqaradi" izohi).
 * Filtrlar URL'da (`?search=&owner=&ordering=&page=&page_size=`). O'chirish — ConfirmModal, 409 `class_in_use` xabari dialog ichida.
 * @param {{ mode: 'teacher' | 'admin' }} props
 */
export default function ClassesList({ mode }) {
  const { t, tx } = useI18n();
  const isAdmin = mode === 'admin';
  const base = isAdmin ? '/admin/classes' : '/teacher/classes';
  useDocumentTitle(t('classes.list.docTitle'));
  const navigate = useNavigate();
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);
  const [formFor, setFormFor] = useState(undefined); // undefined = yopiq, null = yangi, obyekt = tahrirlash
  const [deleting, setDeleting] = useState(null);
  const [importing, setImporting] = useState(false); // fayldan ommaviy yaratish (faqat admin)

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
      { value: '', label: t('classes.list.allOwners') },
      ...(ownersState.data?.results ?? []).map((u) => ({ value: String(u.id), label: `${`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username} (@${u.username})` })),
    ],
    [ownersState.data, t],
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
    toast.success(wasEdit ? t('classes.list.saved', { name: saved.name }) : t('classes.list.created', { name: saved.name }));
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    try {
      await deleteClass(target.id);
    } catch (err) {
      if (err?.response?.status === 409) toast.error(t('classes.list.deleteBlocked'));
      throw err;
    }
    setDeleting(null);
    toast.success(t('classes.list.deleted', { name: target.name }));
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'name',
      header: t('classes.list.colClass'),
      sortable: true,
      className: 'wrap',
      render: (c) => (
        <>
          <Link to={`${base}/${c.id}`} className="cell-title cell-wrap">
            {c.name}
          </Link>
          {c.auto_grade && <Badge variant="info">{t('classes.autoBadge')}</Badge>}
          {c.description && <span className="cell-sub cell-wrap">{c.description}</span>}
        </>
      ),
    },
    ...(isAdmin ? [{ key: 'owner_name', header: t('classes.list.colTeacher'), className: 'wrap', render: (c) => <span className="cell-wrap">{c.owner_name}</span> }] : []),
    { key: 'students_count', header: t('classes.list.colStudents'), sortable: true, className: 'is-num', render: (c) => c.students_count ?? 0 },
    { key: 'tests_count', header: t('classes.list.colTests'), className: 'is-num', render: (c) => c.tests_count ?? 0 },
    { key: 'created_at', header: t('classes.list.colCreated'), sortable: true, render: (c) => formatDate(c.created_at) },
    {
      key: 'actions',
      header: t('classes.list.colActions'),
      hideHeader: true,
      render: (c) => (
        <div className="row-actions">
          <Link to={`${base}/${c.id}`} className="btn btn--secondary btn--sm" aria-label={t('classes.list.openAria', { name: c.name })}>
            <FiExternalLink aria-hidden="true" />
            <span className="btn__label">{t('classes.list.open')}</span>
          </Link>
          {isAdmin && c.can_edit !== false && (
          <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setFormFor(c)} aria-label={t('classes.list.editAria', { name: c.name })}>
            {t('classes.list.edit')}
          </Button>
          )}
          {isAdmin && c.can_edit !== false && (
          <Button variant="danger" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDeleting(c)} aria-label={t('classes.list.deleteAria', { name: c.name })}>
            {t('classes.list.delete')}
          </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title={t('classes.list.title')}
        description={isAdmin ? t('classes.list.descAdmin') : t('classes.list.descTeacher')}
        actions={
          isAdmin && (
            <div className="class-section__actions">
              <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImporting(true)}>
                {t('classes.list.importBtn')}
              </Button>
              <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
                {t('classes.list.newBtn')}
              </Button>
            </div>
          )
        }
      />

      {!isAdmin && (
        <p className="class-auto-note" role="note">
          {t('classes.readOnlyNote')}
        </p>
      )}

      <div className="toolbar">
        <SearchInput label={t('classes.list.searchLabel')} placeholder={t('classes.list.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        {isAdmin && <Select label={t('classes.list.ownerLabel')} hideLabel value={filters.owner} onChange={(owner) => update({ owner })} options={ownerOptions} />}
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={isAdmin ? t('classes.list.captionAdmin') : t('classes.list.captionTeacher')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            onRowClick={(c) => navigate(`${base}/${c.id}`)}
            emptyContent={
              hasFilters ? (
                <EmptyState icon={<FiUsers />} title={t('classes.list.emptyFilterTitle')} description={t('classes.list.emptyFilterDesc')} />
              ) : isAdmin ? (
                <EmptyState
                  icon={<FiUsers />}
                  title={t('classes.list.emptyAdminTitle')}
                  description={t('classes.list.emptyAdminDesc')}
                  action={
                    <Button icon={<FiPlus aria-hidden="true" />} onClick={() => setFormFor(null)}>
                      {t('classes.list.newBtn')}
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon={<FiUsers />} title={t('classes.list.emptyTeacherTitle')} description={t('classes.list.emptyTeacherDesc')} />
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
      {importing && <BulkStudentsModal showOwner onClose={() => setImporting(false)} onDone={reload} />}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title={t('classes.list.deleteTitle')}
        confirmLabel={t('classes.list.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={errorWithHint}
      >
        {deleting && (
          <>
            <p>{tx('classes.list.deleteBody1', { name: <strong>{deleting.name}</strong>, count: Number(deleting.students_count) || 0 })}</p>
            <p>{t('classes.list.deleteBody2')}</p>
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
