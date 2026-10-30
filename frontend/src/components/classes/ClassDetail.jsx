import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBarChart2, FiCalendar, FiClipboard, FiEdit2, FiKey, FiPlus, FiTrash2, FiUpload, FiUser, FiUserMinus, FiUserPlus, FiUsers } from 'react-icons/fi';
import { deleteClass, getClass, listStudents, removeStudent, removeStudents } from '../../api/classes';
import { listTests } from '../../api/tests';
import { Badge, Button, ConfirmModal, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Skeleton } from '../common';
import useAsync from '../../hooks/useAsync';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useUrlFilters from '../../hooks/useUrlFilters';
import { useI18n } from '../../i18n';
import { errorWithHint, extractApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { STATUS_LABELS, STATUS_VARIANTS, label } from '../../utils/labels';
import { testsOfClass } from '../../utils/classes';
import BulkStudentsModal from '../users/BulkStudentsModal';
import { formatGrade } from '../../utils/grades';
import ResetPasswordFlow from '../users/ResetPasswordFlow';
import AddStudentsModal from './AddStudentsModal';
import ClassFormModal from './ClassFormModal';
import ClassSummary from './ClassSummary';
import '../../pages/admin/Admin.css';
import './Classes.css';

const DEFAULT_FILTERS = { search: '', ordering: 'username', page: 1, pageSize: 20 };
const TESTS_LIMIT = 100;

function ClassTests({ classId, mode, tests }) {
  const { t } = useI18n();
  const isAdmin = mode === 'admin';
  const rows = testsOfClass(tests.data?.results, classId);
  const truncated = (tests.data?.count ?? 0) > TESTS_LIMIT;
  const testHref = (test) => (isAdmin ? `/admin/tests/${test.id}` : `/teacher/tests/${test.id}`);

  return (
    <section className="class-section" aria-labelledby="class-tests-title" aria-busy={tests.loading}>
      <div className="class-section__head">
        <h2 id="class-tests-title">{t('classes.detail.tests.title')}</h2>
        {!isAdmin && (
          <Link to="/teacher/tests/new" className="btn btn--secondary btn--sm">
            <FiPlus aria-hidden="true" />
            <span className="btn__label">{t('classes.detail.tests.newTest')}</span>
          </Link>
        )}
      </div>
      {tests.error ? (
        <ErrorState message={tests.error.message} onRetry={tests.reload} compact />
      ) : tests.loading && !tests.data ? (
        <div role="status">
          <span className="sr-only">{t('classes.detail.tests.loading')}</span>
          <Skeleton height={56} radius="12px" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          icon={<FiClipboard />}
          title={t('classes.detail.tests.emptyTitle')}
          description={isAdmin ? undefined : t('classes.detail.tests.emptyDesc')}
        />
      ) : (
        <ul className="class-tests">
          {rows.map((test) => (
            <li key={test.id} className="class-tests__item">
              <div className="class-tests__main">
                <Link to={testHref(test)} className="cell-title cell-wrap">
                  {test.title}
                </Link>
                <span className="class-tests__badges">
                  <Badge variant={STATUS_VARIANTS[test.status]}>{label(STATUS_LABELS, test.status)}</Badge>
                  <span className="cell-mono cell-sub">{test.test_code}</span>
                </span>
              </div>
              {!isAdmin && (
                <Link to={`/teacher/tests/${test.id}?tab=results&class=${classId}`} className="btn btn--secondary btn--sm" aria-label={t('classes.detail.tests.resultsAria', { title: test.title })}>
                  <FiBarChart2 aria-hidden="true" />
                  <span className="btn__label">{t('classes.detail.tests.results')}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {truncated && (
        <p className="class-tests__note" role="note">
          {t('classes.detail.tests.limit', { limit: TESTS_LIMIT })}
        </p>
      )}
    </section>
  );
}

/**
 * Sinf tafsiloti (admin: /admin/classes/:id — tahrirlash, o'chirish, a'zolarni boshqarish, parol tiklash; teacher:
 * /teacher/classes/:id — FAQAT O'QISH). Sarlavha, a'zolar jadvali (qidiruv, tartib, sahifalash, bitta/ommaviy olib tashlash,
 * "O'quvchi qo'shish"), tayinlangan testlar.
 * @param {{ mode: 'teacher' | 'admin' }} props
 */
export default function ClassDetail({ mode }) {
  const { t, tx } = useI18n();
  const isAdmin = mode === 'admin';
  const base = isAdmin ? '/admin/classes' : '/teacher/classes';
  const { id } = useParams();
  const navigate = useNavigate();
  const validId = /^\d{1,18}$/.test(id || '');
  const [filters, update] = useUrlFilters(DEFAULT_FILTERS);

  const cls = useAsync((signal) => (validId ? getClass(id, { signal }) : Promise.reject({ isAxiosError: true, response: { status: 404, data: {} } })), `class:${id}`);
  const school = cls.data && String(cls.data.id) === String(id) ? cls.data : null;
  // Sinflarni faqat admin boshqaradi: o'qituvchi uchun yozuv amallari (tahrirlash, a'zolar, parol) ko'rinmaydi.
  const canEdit = isAdmin && school?.can_edit !== false;
  useDocumentTitle(school ? t('classes.detail.docTitle', { name: school.name }) : t('classes.detail.docTitleDefault'));

  const params = { page: filters.page, page_size: filters.pageSize, search: filters.search, ordering: filters.ordering };
  const students = useAsync(
    (signal) => (validId ? listStudents(id, params, { signal }) : Promise.resolve(null)),
    JSON.stringify([id, params]),
  );

  // Sinfga tayinlangan testlar: "Testlar" va "Jamlama natijalar" bo'limlari uchun BITTA so'rov.
  const tests = useAsync((signal) => (validId ? listTests({ access: 'classes', page_size: TESTS_LIMIT, ordering: '-created_at' }, { signal }) : Promise.resolve(null)), `class-tests:${id}`);

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false); // fayldan ommaviy yaratish (Bosqich 9b)
  const [resetting, setResetting] = useState(null); // parolni tiklash oqimi (a'zo qatori)
  const [dialog, setDialog] = useState(null); // 'delete'
  const [removing, setRemoving] = useState(null); // bitta o'quvchi
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());

  const rows = students.data?.results ?? [];
  const count = students.data?.count ?? 0;
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someOnPage = rows.some((r) => selected.has(r.id));

  const toggleRow = (rowId) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPage) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });

  const reloadAll = () => {
    cls.reload();
    students.reload();
  };

  const afterRemoval = (removedCount, removedIds) => {
    setSelected((prev) => {
      const next = new Set(prev);
      removedIds.forEach((x) => next.delete(x));
      return next;
    });
    const removedAllOnPage = rows.every((r) => removedIds.includes(r.id));
    if (removedAllOnPage && filters.page > 1) update({ page: filters.page - 1 });
    cls.reload();
    students.reload();
    return removedCount;
  };

  const confirmRemoveOne = async () => {
    const target = removing;
    await removeStudent(id, target.id);
    setRemoving(null);
    toast.success(t('classes.detail.removedOne', { name: target.full_name }));
    afterRemoval(1, [target.id]);
  };

  const confirmRemoveBulk = async () => {
    const ids = [...selected];
    const result = await removeStudents(id, ids);
    setBulkOpen(false);
    toast.success(t('classes.detail.removedBulk', { n: result?.removed ?? ids.length }));
    afterRemoval(ids.length, ids);
  };

  const confirmDelete = async () => {
    try {
      await deleteClass(id);
    } catch (err) {
      if (err?.response?.status === 409) toast.error(t('classes.detail.deleteBlocked'));
      throw err;
    }
    setDialog(null);
    toast.success(t('classes.detail.deletedToast', { name: school.name }));
    navigate(base);
  };

  const backLink = { to: base, label: t('classes.detail.backLabel') };

  if (cls.error && !school) {
    const gone = cls.error.status === 404;
    return (
      <div className="admin-page">
        <PageHeader title={t('classes.detail.pageTitle')} back={backLink} />
        <ErrorState
          title={gone ? t('classes.detail.notFoundTitle') : t('classes.detail.loadFailedTitle')}
          message={gone ? (isAdmin ? t('classes.detail.notFoundAdmin') : t('classes.detail.notFoundTeacher')) : cls.error.message}
          onRetry={gone ? undefined : cls.reload}
        />
      </div>
    );
  }

  if (!school) {
    return (
      <div className="admin-page" aria-busy="true">
        <PageHeader title={t('classes.detail.loading')} back={backLink} />
        <div className="card" role="status">
          <span className="sr-only">{t('classes.detail.loading')}</span>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} style={{ marginTop: 14 }} />
        </div>
      </div>
    );
  }

  const allColumns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          className="checkbox__input"
          aria-label={t('classes.detail.selectAllAria')}
          checked={allOnPage}
          ref={(el) => {
            if (el) el.indeterminate = !allOnPage && someOnPage;
          }}
          onChange={togglePage}
          disabled={rows.length === 0}
        />
      ),
      width: 44,
      render: (s) => (
        <input
          type="checkbox"
          className="checkbox__input"
          aria-label={t('classes.detail.selectAria', { name: s.full_name, username: s.username })}
          checked={selected.has(s.id)}
          onChange={() => toggleRow(s.id)}
        />
      ),
    },
    {
      key: 'username',
      header: t('classes.detail.colStudent'),
      sortable: true,
      className: 'wrap',
      render: (s) => (
        <>
          <span className="cell-title cell-wrap">{s.full_name}</span>
          <span className="cell-sub cell-wrap">@{s.username}</span>
        </>
      ),
    },
    { key: 'grade_level', header: t('classes.detail.colGrade'), render: (s) => formatGrade(s.grade_level) || <span className="cell-muted">{t('classes.detail.gradeNone')}</span> },
    { key: 'joined_at', header: t('classes.detail.colJoined'), sortable: true, render: (s) => formatDate(s.joined_at) },
    { key: 'last_login', header: t('classes.detail.colLastLogin'), render: (s) => (s.last_login ? formatDate(s.last_login, { withTime: true }) : <span className="cell-muted">{t('classes.detail.neverLoggedIn')}</span>) },
    {
      key: 'actions',
      header: t('classes.detail.colActions'),
      hideHeader: true,
      render: (s) => (
        <div className="row-actions">
          <Button variant="secondary" size="sm" icon={<FiKey aria-hidden="true" />} onClick={() => setResetting(s)} aria-label={t('classes.detail.resetAria', { name: s.full_name, username: s.username })}>
            {t('classes.detail.resetPassword')}
          </Button>
          <Button variant="danger" size="sm" icon={<FiUserMinus aria-hidden="true" />} onClick={() => setRemoving(s)} aria-label={t('classes.detail.removeAria', { name: s.full_name })}>
            {t('classes.detail.remove')}
          </Button>
        </div>
      ),
    },
  ];
  const columns = canEdit ? allColumns : allColumns.filter((c) => c.key !== 'select' && c.key !== 'actions');

  const hasSearch = Boolean(filters.search);

  return (
    <div className="admin-page">
      <PageHeader
        title={school.name}
        back={backLink}
        description={school.description || undefined}
        actions={
          canEdit && (
          <div className="status-actions">
            <Button variant="secondary" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setEditing(true)}>
              {t('classes.detail.edit')}
            </Button>
            <Button variant="danger" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setDialog('delete')}>
              {t('classes.detail.delete')}
            </Button>
          </div>
          )
        }
      />

      {school.auto_grade && (
        <p className="class-auto-note" role="note">
          <Badge variant="info">{t('classes.autoBadge')}</Badge> {canEdit ? t('classes.autoNoteOwner') : t('classes.autoNoteReadonly', { owner: school.owner_name })}
        </p>
      )}
      {!isAdmin && (
        <p className="class-auto-note" role="note">
          {t('classes.readOnlyNote')}
        </p>
      )}

      <ul className="class-head" aria-label={t('classes.detail.summaryAria')}>
        <li>
          <FiUsers aria-hidden="true" /> {t('classes.detail.headStudents', { count: Number(school.students_count) || 0 })}
        </li>
        <li>
          <FiClipboard aria-hidden="true" /> {t('classes.detail.headTests', { count: Number(school.tests_count) || 0 })}
        </li>
        <li>
          <FiCalendar aria-hidden="true" /> {t('classes.detail.headCreated', { date: formatDate(school.created_at) })}
        </li>
        {isAdmin && (
          <li>
            <FiUser aria-hidden="true" /> {t('classes.detail.headOwner', { name: school.owner_name })}
          </li>
        )}
      </ul>

      <section className="class-section" aria-labelledby="class-students-title" aria-busy={students.loading}>
        <div className="class-section__head">
          <h2 id="class-students-title">{t('classes.detail.studentsTitle')}</h2>
          {canEdit && (
          <div className="class-section__actions">
            <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setImporting(true)}>
              {t('classes.detail.importBtn')}
            </Button>
            <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setAdding(true)}>
              {t('classes.detail.addBtn')}
            </Button>
          </div>
          )}
        </div>

        <div className="toolbar">
          <SearchInput label={t('classes.detail.searchLabel')} placeholder={t('classes.detail.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        </div>

        {selected.size > 0 && (
          <div className="class-bulk-bar" role="region" aria-label={t('classes.detail.bulkRegion')}>
            <p aria-live="polite">{t('classes.detail.bulkSelected', { n: selected.size })}</p>
            <Button variant="danger" size="sm" icon={<FiUserMinus aria-hidden="true" />} onClick={() => setBulkOpen(true)}>
              {t('classes.detail.bulkRemove')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              {t('classes.detail.clearSelection')}
            </Button>
          </div>
        )}

        {students.error ? (
          <ErrorState
            message={students.error.message}
            onRetry={() => {
              if (students.error?.status === 404 && filters.page > 1) update({ page: 1 });
              else students.reload();
            }}
          />
        ) : (
          <>
            <DataTable
              caption={t('classes.detail.tableCaption')}
              columns={columns}
              rows={rows}
              loading={students.loading}
              ordering={filters.ordering}
              onOrderingChange={(ordering) => update({ ordering })}
              rowClassName={(s) => (selected.has(s.id) ? 'is-selected' : '')}
              emptyContent={
                <EmptyState
                  icon={<FiUsers />}
                  title={hasSearch ? t('classes.detail.emptySearchTitle') : t('classes.detail.emptyTitle')}
                  description={hasSearch ? t('classes.detail.emptySearchDesc') : canEdit ? t('classes.detail.emptyDesc') : t('classes.detail.emptyDescReadonly')}
                  action={
                    !hasSearch && canEdit ? (
                      <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setAdding(true)}>
                        {t('classes.detail.addBtn')}
                      </Button>
                    ) : null
                  }
                />
              }
            />
            <Pagination
              page={filters.page}
              pageSize={filters.pageSize}
              count={count}
              disabled={students.loading}
              onPageChange={(page) => update({ page })}
              onPageSizeChange={(pageSize) => update({ pageSize })}
              label={t('classes.detail.paginationLabel')}
            />
          </>
        )}
      </section>

      <ClassTests classId={id} mode={mode} tests={tests} />
      <ClassSummary classId={id} tests={tests} />

      {editing && (
        <ClassFormModal
          schoolClass={school}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            toast.success(t('classes.detail.savedToast', { name: saved.name }));
            cls.reload();
          }}
        />
      )}
      {adding && (
        <AddStudentsModal
          classId={id}
          className={school.name}
          onClose={() => setAdding(false)}
          onChanged={reloadAll}
          onOpenBulk={() => {
            setAdding(false);
            setImporting(true);
          }}
        />
      )}
      {importing && <BulkStudentsModal classId={id} className={school.name} onClose={() => setImporting(false)} onDone={reloadAll} />}
      {resetting && <ResetPasswordFlow target={resetting} onClose={() => setResetting(null)} />}

      <ConfirmModal
        open={Boolean(removing)}
        danger
        title={t('classes.detail.removeOneTitle')}
        confirmLabel={t('classes.detail.removeConfirm')}
        onConfirm={confirmRemoveOne}
        onCancel={() => setRemoving(null)}
        getErrorMessage={extractApiError}
      >
        {removing && (
          <>
            <p>
              {tx('classes.detail.removeOneBody1', {
                student: <strong>{removing.full_name}</strong>,
                username: removing.username,
                class: <strong>{school.name}</strong>,
              })}
            </p>
            <p>{t('classes.detail.removeOneBody2')}</p>
          </>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={bulkOpen}
        danger
        title={t('classes.detail.removeBulkTitle')}
        confirmLabel={t('classes.detail.removeConfirm')}
        onConfirm={confirmRemoveBulk}
        onCancel={() => setBulkOpen(false)}
        getErrorMessage={extractApiError}
      >
        <p>{tx('classes.detail.removeBulkBody1', { n: <strong>{selected.size}</strong>, class: <strong>{school.name}</strong> })}</p>
        <p>{t('classes.detail.removeBulkBody2')}</p>
      </ConfirmModal>

      <ConfirmModal
        open={dialog === 'delete'}
        danger
        title={t('classes.detail.deleteTitle')}
        confirmLabel={t('classes.detail.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={() => setDialog(null)}
        getErrorMessage={errorWithHint}
      >
        <p>{tx('classes.detail.deleteBody1', { class: <strong>{school.name}</strong>, n: school.students_count })}</p>
        <p>{t('classes.detail.deleteBody2')}</p>
      </ConfirmModal>
    </div>
  );
}
