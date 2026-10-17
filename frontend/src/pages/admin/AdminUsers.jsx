import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiEdit2, FiTrash2, FiUsers } from 'react-icons/fi';
import { deleteUser, listUsers, updateUser } from '../../api/users';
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
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { extractApiError, parseApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { ROLE_VARIANTS, fullName } from '../../utils/labels';
import { ROLE_LABELS } from '../../utils/roles';
import './Admin.css';

const ROLE_FILTER = [
  { value: '', label: 'Barcha rollar' },
  { value: 'admin', label: ROLE_LABELS.admin },
  { value: 'teacher', label: ROLE_LABELS.teacher },
  { value: 'student', label: ROLE_LABELS.student },
];
const ROLE_FORM = ROLE_FILTER.slice(1);
const ACTIVE_FILTER = [
  { value: '', label: 'Barcha holatlar' },
  { value: 'true', label: 'Faol' },
  { value: 'false', label: 'Nofaol' },
];
const FORM_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'role', 'is_active'];

const INITIAL_FILTERS = { search: '', role: '', active: '', ordering: '-created_at', page: 1, pageSize: 20 };

function UserEditModal({ user, isSelf, onClose, onSaved }) {
  const [values, setValues] = useState({
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
    role: user.role,
    is_active: user.is_active,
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
    try {
      const updated = await updateUser(user.id, payload);
      onSaved(updated);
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
      title={`Tahrirlash: @${user.username}`}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Bekor qilish
          </Button>
          <Button type="submit" form="user-edit-form" loading={saving}>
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
      <form id="user-edit-form" className="form-grid" onSubmit={submit} noValidate>
        <Input label="Ism" value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="off" />
        <Input label="Familiya" value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="off" />
        <Input className="span-2" label="Email" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="off" />
        <Input className="span-2" label="Telefon" type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="off" />
        <Select
          className="span-2"
          label="Rol"
          value={values.role}
          onChange={(role) => setValues((v) => ({ ...v, role }))}
          options={ROLE_FORM}
          error={errors.role}
          disabled={isSelf}
          hint={isSelf ? "O'z rolingizni o'zgartira olmaysiz." : undefined}
        />
        <Checkbox
          className="span-2"
          label="Faol (tizimga kira oladi)"
          checked={values.is_active}
          onChange={(e) => setValues((v) => ({ ...v, is_active: e.target.checked }))}
          disabled={isSelf}
          hint={isSelf ? "O'zingizni nofaol qila olmaysiz." : errors.is_active}
        />
      </form>
    </Modal>
  );
}

export default function AdminUsers() {
  useDocumentTitle('Foydalanuvchilar');
  const { user: me, refreshUser } = useAuth();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  // Har qanday filtr o'zgarsa 1-sahifaga qaytamiz (patch ichida page berilsa o'sha ustun turadi).
  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));

  const params = {
    page: filters.page,
    page_size: filters.pageSize,
    search: filters.search,
    role: filters.role,
    is_active: filters.active,
    ordering: filters.ordering,
  };
  const { data, error, loading, reload } = useAsync((signal) => listUsers(params, { signal }), JSON.stringify(params));

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasFilters = Boolean(filters.search || filters.role || filters.active);

  const handleRetry = () => {
    // Mavjud bo'lmagan sahifa (404 "Invalid page") — 1-sahifaga qaytamiz.
    if (error?.status === 404 && filters.page > 1) update({ page: 1 });
    else reload();
  };

  const onSaved = (updated) => {
    setEditing(null);
    toast.success(`@${updated.username} ma'lumotlari saqlandi`);
    if (updated.id === me?.id) refreshUser().catch(() => {});
    reload();
  };

  const confirmDelete = async () => {
    const target = deleting;
    await deleteUser(target.id);
    setDeleting(null);
    toast.success(`@${target.username} o'chirildi`);
    // So'nggi sahifadagi yagona yozuv o'chirilsa — oldingi sahifaga.
    if (rows.length === 1 && filters.page > 1) update({ page: filters.page - 1 });
    else reload();
  };

  const columns = [
    {
      key: 'username',
      header: 'Login',
      sortable: true,
      render: (u) => (
        <>
          <span className="cell-title">@{u.username}</span>
          {u.id === me?.id && (
            <>
              {' '}
              <Badge variant="primary">Siz</Badge>
            </>
          )}
        </>
      ),
    },
    { key: 'name', header: "To'liq ism", className: 'wrap', render: (u) => fullName({ first_name: u.first_name, last_name: u.last_name }) || '—' },
    { key: 'email', header: 'Email', className: 'wrap', render: (u) => u.email || '—' },
    { key: 'role', header: 'Rol', sortable: true, render: (u) => <Badge variant={ROLE_VARIANTS[u.role]}>{ROLE_LABELS[u.role] || u.role}</Badge> },
    {
      key: 'is_active',
      header: 'Holati',
      render: (u) => <Badge variant={u.is_active ? 'success' : 'warning'}>{u.is_active ? 'Faol' : 'Nofaol'}</Badge>,
    },
    { key: 'created_at', header: "Ro'yxatdan o'tgan", sortable: true, render: (u) => formatDate(u.created_at) },
    {
      key: 'last_login',
      header: 'Oxirgi kirish',
      sortable: true,
      render: (u) => (u.last_login ? formatDate(u.last_login, { withTime: true }) : <span className="cell-muted">Hech qachon</span>),
    },
    {
      key: 'actions',
      header: 'Amallar',
      hideHeader: true,
      render: (u) => {
        const isSelf = u.id === me?.id;
        return (
          <div className="row-actions">
            <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setEditing(u)} aria-label={`Tahrirlash: @${u.username}`}>
              Tahrirlash
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<FiTrash2 aria-hidden="true" />}
              onClick={() => setDeleting(u)}
              disabled={isSelf}
              title={isSelf ? "O'zingizni o'chira olmaysiz" : undefined}
              aria-label={isSelf ? "O'chirish: o'zingizni o'chira olmaysiz" : `O'chirish: @${u.username}`}
            >
              O&apos;chirish
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="admin-page">
      <PageHeader title="Foydalanuvchilar" description="Barcha foydalanuvchilarni qidirish, tahrirlash va boshqarish." />

      <div className="toolbar">
        <SearchInput label="Foydalanuvchini qidirish" placeholder="Login, ism yoki email…" onChange={(search) => update({ search })} />
        <Select label="Rol bo'yicha" hideLabel value={filters.role} onChange={(role) => update({ role })} options={ROLE_FILTER} />
        <Select label="Holat bo'yicha" hideLabel value={filters.active} onChange={(active) => update({ active })} options={ACTIVE_FILTER} />
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={handleRetry} />
      ) : (
        <>
          <DataTable
            caption="Foydalanuvchilar ro'yxati"
            columns={columns}
            rows={rows}
            loading={loading}
            ordering={filters.ordering}
            onOrderingChange={(ordering) => update({ ordering })}
            emptyContent={
              <EmptyState
                icon={<FiUsers />}
                title={hasFilters ? 'Hech narsa topilmadi' : "Hozircha foydalanuvchilar yo'q"}
                description={hasFilters ? "Qidiruv yoki filtrlarni o'zgartirib ko'ring." : undefined}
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

      {editing && <UserEditModal key={editing.id} user={editing} isSelf={editing.id === me?.id} onClose={() => setEditing(null)} onSaved={onSaved} />}

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title="Foydalanuvchini o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        getErrorMessage={extractApiError}
      >
        {deleting && (
          <>
            <p>
              <strong>@{deleting.username}</strong> ({fullName(deleting)}) butunlay o&apos;chiriladi.
            </p>
            <p>
              Diqqat: foydalanuvchining barcha testlari va test urinishlari (natijalari) ham <strong>birga o&apos;chib ketadi</strong>. Bu amalni
              qaytarib bo&apos;lmaydi. Faqat kirishni to&apos;xtatmoqchi bo&apos;lsangiz, &quot;Tahrirlash&quot; orqali foydalanuvchini nofaol qiling.
            </p>
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
