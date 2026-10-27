import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiEdit2, FiKey, FiTrash2, FiUpload, FiUserPlus, FiUsers, FiX } from 'react-icons/fi';
import { approveTeacher, deleteUser, listUsers, rejectTeacher, updateUser } from '../../api/users';
import {
  Badge,
  Button,
  Checkbox,
  ConfirmModal,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
} from '../../components/common';
import BulkStudentsModal from '../../components/users/BulkStudentsModal';
import ResetPasswordFlow from '../../components/users/ResetPasswordFlow';
import TemporaryPasswordModal from '../../components/users/TemporaryPasswordModal';
import UserCreateModal from '../../components/users/UserCreateModal';
import useUrlFilters from '../../hooks/useUrlFilters';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { useI18n } from '../../i18n';
import { parseApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { formatGrade, gradeOptions, parseGrade } from '../../utils/grades';
import { ROLE_VARIANTS, TEACHER_REQUEST_LABELS, TEACHER_REQUEST_VARIANTS, fullName } from '../../utils/labels';
import { ROLE_LABELS } from '../../utils/roles';
import './Admin.css';

const FORM_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'role', 'is_active', 'grade_level'];

// URL query: ?search=&role=&active=&teacher_request=&ordering=&page=&page_size= (useUrlFilters)
const INITIAL_FILTERS = { search: '', role: '', active: '', teacher_request: '', ordering: '-created_at', page: 1, pageSize: 20 };

// Xato matni + kodga mos yo'l-yo'riq (backend xabari birinchi).
// (user_has_data dialogda alohida "Nofaol qilish" tugmasi bor — hint takrorlanmaydi.)
const withHint = (err) => {
  const p = parseApiError(err);
  return p.hint && p.code !== 'user_has_data' ? `${p.message} ${p.hint}` : p.message;
};

const ACTION_RUN = { approve: (id) => approveTeacher(id), reject: (id) => rejectTeacher(id) };

function UserEditModal({ user, isSelf, onClose, onSaved }) {
  const { t } = useI18n();
  const roleOptions = ['admin', 'teacher', 'student'].map((value) => ({ value, label: ROLE_LABELS[value] }));
  const gradeFormOptions = gradeOptions(t('admin.users.gradeNone'));
  const [values, setValues] = useState({
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
    role: user.role,
    is_active: user.is_active,
    grade_level: user.grade_level == null ? '' : String(user.grade_level),
  });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setBanner('');
    const payload = { first_name: values.first_name.trim(), last_name: values.last_name.trim(), email: values.email.trim(), phone: values.phone.trim() };
    // O'z roli va holati serverda ham bloklanadi — mijoz ularni umuman yubormaydi.
    if (!isSelf) {
      payload.role = values.role;
      payload.is_active = values.is_active;
    }
    // Daraja faqat o'quvchida (backend boshqa rolda 400 beradi); rol o'zgartirilmasa yuboriladi, bo'sh -> null (tozalash).
    if (user.role === 'student' && values.role === 'student') {
      payload.grade_level = parseGrade(values.grade_level);
    }
    try {
      const updated = await updateUser(user.id, payload);
      onSaved(updated);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !FORM_FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || hasUnknown) setBanner(parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message);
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
      title={t('admin.users.edit.title', { username: user.username })}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="user-edit-form" loading={saving}>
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
      <form id="user-edit-form" className="form-grid" onSubmit={submit} noValidate>
        <Input label={t('admin.users.edit.firstName')} value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="off" />
        <Input label={t('admin.users.edit.lastName')} value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="off" />
        <Input className="span-2" label={t('admin.users.colEmail')} type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="off" />
        <Input className="span-2" label={t('admin.users.edit.phone')} type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="off" />
        {user.teacher_request && (
          <p className="span-2 form-note">
            {t('admin.users.edit.requestState')}{' '}
            <Badge variant={TEACHER_REQUEST_VARIANTS[user.teacher_request]}>{TEACHER_REQUEST_LABELS[user.teacher_request] || user.teacher_request}</Badge>
            <span className="form-note__hint">{t('admin.users.edit.requestHint')}</span>
          </p>
        )}
        <Select
          className="span-2"
          label={t('admin.users.edit.role')}
          value={values.role}
          onChange={(role) => setValues((v) => ({ ...v, role }))}
          options={roleOptions}
          error={errors.role}
          disabled={isSelf}
          hint={isSelf ? t('admin.users.edit.roleSelfHint') : undefined}
        />
        {user.role === 'student' && values.role === 'student' && (
          <Select
            className="span-2"
            label={t('admin.users.edit.grade')}
            value={values.grade_level}
            onChange={(grade_level) => setValues((v) => ({ ...v, grade_level }))}
            options={gradeFormOptions}
            error={errors.grade_level}
            hint={t('admin.users.edit.gradeHint')}
          />
        )}
        <Checkbox
          className="span-2"
          label={t('admin.users.edit.isActive')}
          checked={values.is_active}
          onChange={(e) => setValues((v) => ({ ...v, is_active: e.target.checked }))}
          disabled={isSelf}
          hint={isSelf ? t('admin.users.edit.activeSelfHint') : errors.is_active}
        />
      </form>
    </Modal>
  );
}

export default function AdminUsers() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('admin.users.docTitle'));
  const roleFilter = [
    { value: '', label: t('admin.users.allRoles') },
    { value: 'admin', label: ROLE_LABELS.admin },
    { value: 'teacher', label: ROLE_LABELS.teacher },
    { value: 'student', label: ROLE_LABELS.student },
  ];
  const activeFilter = [
    { value: '', label: t('admin.users.allStatuses') },
    { value: 'true', label: t('admin.users.active') },
    { value: 'false', label: t('admin.users.inactive') },
  ];
  const requestFilter = [
    { value: '', label: t('admin.users.requestAll') },
    { value: 'pending', label: TEACHER_REQUEST_LABELS.pending },
    { value: 'rejected', label: TEACHER_REQUEST_LABELS.rejected },
  ];
  const actionText = {
    approve: {
      title: t('admin.users.approveTitle'),
      confirm: t('admin.users.approveConfirm'),
      done: (u) => t('admin.users.approved', { username: u.username }),
    },
    reject: {
      title: t('admin.users.rejectTitle'),
      confirm: t('admin.users.rejectConfirm'),
      done: (u) => t('admin.users.rejected', { username: u.username }),
    },
  };
  const { user: me, refreshUser } = useAuth();
  // Filtrlar URL query'da: orqaga/oldinga va tafsilotdan qaytganda tiklanadi; har o'zgarishda 1-sahifa.
  const [filters, update] = useUrlFilters(INITIAL_FILTERS);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteCode, setDeleteCode] = useState(null); // 409 kodi (user_has_data -> "Nofaol qilish" taklifi)
  const [resolving, setResolving] = useState(null); // { user, action: 'approve' | 'reject' }
  const [resetting, setResetting] = useState(null); // parolni tiklash oqimi (foydalanuvchi qatori)
  const [creating, setCreating] = useState(false); // "Yangi foydalanuvchi" formasi
  const [created, setCreated] = useState(null); // yaratilgan foydalanuvchi + vaqtinchalik parol (yopilganda null -> xotiradan o'chadi)
  const [bulkOpen, setBulkOpen] = useState(false);

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    role: filters.role,
    is_active: filters.active,
    teacher_request: filters.teacher_request,
    ordering: filters.ordering,
  };
  const { data, error, loading, reload } = useAsync((signal) => listUsers(params, { signal }), JSON.stringify(params));

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.role || filters.active || filters.teacher_request);

  const handleRetry = () => {
    // Mavjud bo'lmagan sahifa (404 "Invalid page") — 1-sahifaga qaytamiz.
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const onSaved = (updated) => {
    setEditing(null);
    toast.success(t('admin.users.saved', { username: updated.username }));
    // ATAYIN jim: saqlash allaqachon muvaffaqiyatli (toast); faqat o'z Navbar nusxasini yangilash urinishi, keyingi so'rovda tiklanadi.
    if (updated.id === me?.id) refreshUser().catch(() => {});
    reload();
  };

  const closeDelete = () => {
    setDeleting(null);
    setDeleteCode(null);
  };

  // 409 user_has_data: o'chirish o'rniga nofaol qilish (kirish to'xtaydi, ma'lumotlar saqlanadi).
  const deactivate = async () => {
    const target = deleting;
    await updateUser(target.id, { is_active: false });
    closeDelete();
    toast.success(t('admin.users.deactivated', { username: target.username }));
    reload();
  };

  const confirmResolve = async () => {
    const { user: target, action } = resolving;
    const cfg = actionText[action];
    try {
      await ACTION_RUN[action](target.id);
    } catch (err) {
      // Boshqa admin allaqachon hal qilgan bo'lishi mumkin: ro'yxatni yangilaymiz (xato dialogda qoladi).
      if (parseApiError(err).code === 'no_pending_request') reload();
      throw err;
    }
    setResolving(null);
    toast.success(cfg.done(target));
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    await deleteUser(target.id);
    closeDelete();
    toast.success(t('admin.users.deleted', { username: target.username }));
    // So'nggi sahifadagi yagona yozuv o'chirilsa — oldingi sahifaga.
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'username',
      header: t('admin.users.colLogin'),
      sortable: true,
      render: (u) => (
        <>
          <span className="cell-title">@{u.username}</span>
          {u.id === me?.id && (
            <>
              {' '}
              <Badge variant="primary">{t('admin.users.you')}</Badge>
            </>
          )}
        </>
      ),
    },
    { key: 'name', header: t('admin.users.colName'), className: 'wrap', render: (u) => fullName({ first_name: u.first_name, last_name: u.last_name }) || '—' },
    { key: 'email', header: t('admin.users.colEmail'), className: 'wrap', render: (u) => u.email || '—' },
    {
      key: 'role',
      header: t('admin.users.colRole'),
      sortable: true,
      render: (u) => (
        <>
          <Badge variant={ROLE_VARIANTS[u.role]}>{ROLE_LABELS[u.role] || u.role}</Badge>
          {u.teacher_request && (
            <>
              {' '}
              <Badge variant={TEACHER_REQUEST_VARIANTS[u.teacher_request]}>{TEACHER_REQUEST_LABELS[u.teacher_request] || u.teacher_request}</Badge>
            </>
          )}
        </>
      ),
    },
    { key: 'grade_level', header: t('admin.users.colGrade'), render: (u) => (u.role === 'student' ? formatGrade(u.grade_level) || <span className="cell-muted">{t('admin.users.gradeNone')}</span> : '—') },
    {
      key: 'is_active',
      header: t('admin.users.colStatus'),
      render: (u) => <Badge variant={u.is_active ? 'success' : 'warning'}>{u.is_active ? t('admin.users.active') : t('admin.users.inactive')}</Badge>,
    },
    { key: 'created_at', header: t('admin.users.colCreated'), sortable: true, render: (u) => formatDate(u.created_at) },
    {
      key: 'last_login',
      header: t('admin.users.colLastLogin'),
      sortable: true,
      render: (u) => (u.last_login ? formatDate(u.last_login, { withTime: true }) : <span className="cell-muted">{t('admin.users.never')}</span>),
    },
    {
      key: 'actions',
      header: t('admin.users.colActions'),
      hideHeader: true,
      render: (u) => {
        const isSelf = u.id === me?.id;
        return (
          <div className="row-actions">
            {u.teacher_request === 'pending' && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<FiCheck aria-hidden="true" />}
                  onClick={() => setResolving({ user: u, action: 'approve' })}
                  aria-label={t('admin.users.approveAria', { username: u.username })}
                >
                  {t('admin.users.approve')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FiX aria-hidden="true" />}
                  onClick={() => setResolving({ user: u, action: 'reject' })}
                  aria-label={t('admin.users.rejectAria', { username: u.username })}
                >
                  {t('admin.users.reject')}
                </Button>
              </>
            )}
            <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setEditing(u)} aria-label={t('admin.users.editAria', { username: u.username })}>
              {t('admin.edit')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<FiKey aria-hidden="true" />}
              onClick={() => setResetting(u)}
              disabled={isSelf || !u.is_active}
              title={isSelf ? t('admin.users.resetSelfTitle') : !u.is_active ? t('admin.users.resetInactiveTitle') : undefined}
              aria-label={
                isSelf
                  ? t('admin.users.resetSelfAria')
                  : !u.is_active
                    ? t('admin.users.resetInactiveAria', { username: u.username })
                    : t('admin.users.resetAria', { username: u.username })
              }
            >
              {t('admin.users.resetPassword')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<FiTrash2 aria-hidden="true" />}
              onClick={() => setDeleting(u)}
              disabled={isSelf}
              title={isSelf ? t('admin.users.deleteSelfTitle') : undefined}
              aria-label={isSelf ? t('admin.users.deleteSelfAria') : t('admin.users.deleteAria', { username: u.username })}
            >
              {t('admin.delete')}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader
        title={t('admin.users.title')}
        description={t('admin.users.description')}
        actions={
          <div className="users-actions">
            <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setBulkOpen(true)}>
              {t('admin.users.bulk')}
            </Button>
            <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setCreating(true)}>
              {t('admin.users.create')}
            </Button>
          </div>
        }
      />

      <div className="toolbar">
        <SearchInput label={t('admin.users.searchLabel')} placeholder={t('admin.users.searchPlaceholder')} value={filters.search} onChange={(search) => update({ search })} />
        <Select label={t('admin.users.byRole')} hideLabel value={filters.role} onChange={(role) => update({ role })} options={roleFilter} />
        <Select label={t('admin.users.byActive')} hideLabel value={filters.active} onChange={(active) => update({ active })} options={activeFilter} />
        <Select
          label={t('admin.users.byRequest')}
          hideLabel
          value={filters.teacher_request}
          onChange={(teacher_request) => update({ teacher_request })}
          options={requestFilter}
        />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption={t('admin.users.caption')}
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiUsers />}
                title={hasFilters ? t('admin.nothingFound') : t('admin.users.emptyTitle')}
                description={hasFilters ? t('admin.changeFilters') : undefined}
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

      {creating && (
        <UserCreateModal
          onClose={() => setCreating(false)}
          onCreated={(user) => {
            setCreating(false);
            setCreated({ username: user.username, full_name: fullName(user), temporary_password: user.temporary_password });
            reload();
          }}
        />
      )}
      {created && (
        <TemporaryPasswordModal
          account={created}
          title={t('admin.users.createdTitle')}
          intro={t('admin.users.createdIntro')}
          onClose={() => setCreated(null)}
        />
      )}
      {resetting && <ResetPasswordFlow target={resetting} onClose={() => setResetting(null)} />}
      {bulkOpen && <BulkStudentsModal showOwner onClose={() => setBulkOpen(false)} onDone={reload} />}

      {editing && <UserEditModal key={editing.id} user={editing} isSelf={editing.id === me?.id} onClose={() => setEditing(null)} onSaved={onSaved} />}

      <ConfirmModal
        open={Boolean(resolving)}
        title={resolving ? actionText[resolving.action].title : ''}
        confirmLabel={resolving ? actionText[resolving.action].confirm : t('common.confirm')}
        danger={resolving?.action === 'reject'}
        onConfirm={confirmResolve}
        onCancel={() => setResolving(null)}
        getErrorMessage={withHint}
      >
        {resolving && (
          <p>
            {tx(resolving.action === 'approve' ? 'admin.users.approveBody' : 'admin.users.rejectBody', {
              who: <strong>@{resolving.user.username}</strong>,
              name: fullName(resolving.user),
            })}
          </p>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title={t('admin.users.deleteTitle')}
        confirmLabel={t('admin.users.deleteConfirm')}
        onConfirm={confirmDelete}
        onCancel={closeDelete}
        onError={(err) => setDeleteCode(parseApiError(err).code)}
        getErrorMessage={withHint}
      >
        {deleting && (
          <>
            <p>{tx('admin.users.deleteBody', { who: <strong>@{deleting.username}</strong>, name: fullName(deleting) })}</p>
            <p>{tx('admin.users.deleteWarn', { bold: <strong>{t('admin.users.deleteWarnBold')}</strong> })}</p>
            {deleteCode === 'user_has_data' && deleting.is_active && (
              <Button variant="secondary" size="sm" onClick={deactivate}>
                {t('admin.users.deactivate')}
              </Button>
            )}
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
