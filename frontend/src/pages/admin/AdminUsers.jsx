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
import { parseApiError } from '../../utils/extractApiError';
import { formatDate } from '../../utils/formatDate';
import { formatGrade, gradeOptions, parseGrade } from '../../utils/grades';
import { parseLanguageLevel } from '../../utils/languageLevels';
import LanguageLevelFields from '../../components/language/LanguageLevelFields';
import { ROLE_VARIANTS, TEACHER_REQUEST_LABELS, TEACHER_REQUEST_VARIANTS, fullName } from '../../utils/labels';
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
const REQUEST_FILTER = [
  { value: '', label: "So'rov: barchasi" },
  { value: 'pending', label: "So'rov: kutilmoqda" },
  { value: 'rejected', label: "So'rov: rad etilgan" },
];
const FORM_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'role', 'is_active', 'grade_level', 'english_level', 'russian_level'];
const GRADE_FORM_OPTIONS = gradeOptions('Tanlanmagan');

// URL query: ?search=&role=&active=&teacher_request=&ordering=&page=&page_size= (useUrlFilters)
const INITIAL_FILTERS = { search: '', role: '', active: '', teacher_request: '', ordering: '-created_at', page: 1, pageSize: 20 };

// Xato matni + kodga mos yo'l-yo'riq (backend xabari birinchi).
// (user_has_data dialogda alohida "Nofaol qilish" tugmasi bor — hint takrorlanmaydi.)
const withHint = (err) => {
  const p = parseApiError(err);
  return p.hint && p.code !== 'user_has_data' ? `${p.message} ${p.hint}` : p.message;
};

const ACTION_TEXT = {
  approve: {
    title: "O'qituvchi so'rovini tasdiqlash",
    confirm: 'Ha, tasdiqlash',
    run: (id) => approveTeacher(id),
    done: (u) => `@${u.username} o'qituvchi bo'ldi`,
  },
  reject: {
    title: "O'qituvchi so'rovini rad etish",
    confirm: 'Ha, rad etish',
    run: (id) => rejectTeacher(id),
    done: (u) => `@${u.username} so'rovi rad etildi`,
  },
};

function UserEditModal({ user, isSelf, onClose, onSaved }) {
  const [values, setValues] = useState({
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
    role: user.role,
    is_active: user.is_active,
    grade_level: user.grade_level == null ? '' : String(user.grade_level),
    english_level: parseLanguageLevel(user.english_level),
    russian_level: parseLanguageLevel(user.russian_level),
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
      payload.english_level = values.english_level; // '' = tozalash
      payload.russian_level = values.russian_level;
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
        {user.teacher_request && (
          <p className="span-2 form-note">
            So&apos;rov holati:{' '}
            <Badge variant={TEACHER_REQUEST_VARIANTS[user.teacher_request]}>{TEACHER_REQUEST_LABELS[user.teacher_request] || user.teacher_request}</Badge>
            <span className="form-note__hint"> (faqat ko&apos;rish; tasdiqlash/rad etish ro&apos;yxatdagi amallar orqali)</span>
          </p>
        )}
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
        {user.role === 'student' && values.role === 'student' && (
          <Select
            className="span-2"
            label="Sinf darajasi"
            value={values.grade_level}
            onChange={(grade_level) => setValues((v) => ({ ...v, grade_level }))}
            options={GRADE_FORM_OPTIONS}
            error={errors.grade_level}
            hint="Ixtiyoriy. Darajali testlar faqat mos darajadagi o'quvchilarga ko'rinadi."
          />
        )}
        {user.role === 'student' && values.role === 'student' && (
          <LanguageLevelFields
            idPrefix="admin-edit"
            values={values}
            errors={errors}
            onChange={(name, v) => setValues((prev) => ({ ...prev, [name]: v }))}
          />
        )}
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
    toast.success(`@${updated.username} ma'lumotlari saqlandi`);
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
    toast.success(`@${target.username} nofaol qilindi`);
    reload();
  };

  const confirmResolve = async () => {
    const { user: target, action } = resolving;
    const cfg = ACTION_TEXT[action];
    try {
      await cfg.run(target.id);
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
    {
      key: 'role',
      header: 'Rol',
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
    { key: 'language_levels', header: 'Til darajasi', render: (u) => (u.role === 'student' ? [u.english_level && `Ingliz: ${u.english_level}`, u.russian_level && `Rus: ${u.russian_level}`].filter(Boolean).join(', ') || <span className="cell-muted">—</span> : '—') },
    { key: 'grade_level', header: 'Sinf darajasi', render: (u) => (u.role === 'student' ? formatGrade(u.grade_level) || <span className="cell-muted">Tanlanmagan</span> : '—') },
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
            {u.teacher_request === 'pending' && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<FiCheck aria-hidden="true" />}
                  onClick={() => setResolving({ user: u, action: 'approve' })}
                  aria-label={`Tasdiqlash: @${u.username}`}
                >
                  Tasdiqlash
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FiX aria-hidden="true" />}
                  onClick={() => setResolving({ user: u, action: 'reject' })}
                  aria-label={`Rad etish: @${u.username}`}
                >
                  Rad etish
                </Button>
              </>
            )}
            <Button variant="secondary" size="sm" icon={<FiEdit2 aria-hidden="true" />} onClick={() => setEditing(u)} aria-label={`Tahrirlash: @${u.username}`}>
              Tahrirlash
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<FiKey aria-hidden="true" />}
              onClick={() => setResetting(u)}
              disabled={isSelf || !u.is_active}
              title={isSelf ? "O'z parolingizni Profil sahifasidan almashtiring" : !u.is_active ? "Nofaol foydalanuvchi: avval faollashtiring" : undefined}
              aria-label={
                isSelf
                  ? "Parolni tiklash: o'zingiz uchun mumkin emas (Profil sahifasidan almashtiring)"
                  : !u.is_active
                    ? `Parolni tiklash: @${u.username} nofaol, avval faollashtiring`
                    : `Parolni tiklash: @${u.username}`
              }
            >
              Parolni tiklash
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
      <PageHeader
        title="Foydalanuvchilar"
        description="Barcha foydalanuvchilarni qidirish, tahrirlash va boshqarish."
        actions={
          <div className="users-actions">
            <Button variant="secondary" icon={<FiUpload aria-hidden="true" />} onClick={() => setBulkOpen(true)}>
              O&apos;quvchilarni fayldan yaratish
            </Button>
            <Button icon={<FiUserPlus aria-hidden="true" />} onClick={() => setCreating(true)}>
              Yangi foydalanuvchi
            </Button>
          </div>
        }
      />

      <div className="toolbar">
        <SearchInput label="Foydalanuvchini qidirish" placeholder="Login, ism yoki email…" value={filters.search} onChange={(search) => update({ search })} />
        <Select label="Rol bo'yicha" hideLabel value={filters.role} onChange={(role) => update({ role })} options={ROLE_FILTER} />
        <Select label="Holat bo'yicha" hideLabel value={filters.active} onChange={(active) => update({ active })} options={ACTIVE_FILTER} />
        <Select
          label="O'qituvchi so'rovi bo'yicha"
          hideLabel
          value={filters.teacher_request}
          onChange={(teacher_request) => update({ teacher_request })}
          options={REQUEST_FILTER}
        />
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
          title="Foydalanuvchi yaratildi"
          intro="Akkaunt yaratildi. Quyidagi login va vaqtinchalik parolni foydalanuvchiga uzating."
          onClose={() => setCreated(null)}
        />
      )}
      {resetting && <ResetPasswordFlow target={resetting} onClose={() => setResetting(null)} />}
      {bulkOpen && <BulkStudentsModal showOwner onClose={() => setBulkOpen(false)} onDone={reload} />}

      {editing && <UserEditModal key={editing.id} user={editing} isSelf={editing.id === me?.id} onClose={() => setEditing(null)} onSaved={onSaved} />}

      <ConfirmModal
        open={Boolean(resolving)}
        title={resolving ? ACTION_TEXT[resolving.action].title : ''}
        confirmLabel={resolving ? ACTION_TEXT[resolving.action].confirm : 'Tasdiqlash'}
        danger={resolving?.action === 'reject'}
        onConfirm={confirmResolve}
        onCancel={() => setResolving(null)}
        getErrorMessage={withHint}
      >
        {resolving && (
          <p>
            {resolving.action === 'approve' ? (
              <>
                <strong>@{resolving.user.username}</strong> ({fullName(resolving.user)}) o&apos;qituvchi roliga o&apos;tkaziladi va testlar yarata oladi.
              </>
            ) : (
              <>
                <strong>@{resolving.user.username}</strong> ({fullName(resolving.user)}) so&apos;rovi rad etiladi. U o&apos;quvchi bo&apos;lib qoladi va keyinroq qayta so&apos;rov
                yuborishi mumkin.
              </>
            )}
          </p>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(deleting)}
        danger
        title="Foydalanuvchini o'chirish"
        confirmLabel="Ha, o'chirish"
        onConfirm={confirmDelete}
        onCancel={closeDelete}
        onError={(err) => setDeleteCode(parseApiError(err).code)}
        getErrorMessage={withHint}
      >
        {deleting && (
          <>
            <p>
              <strong>@{deleting.username}</strong> ({fullName(deleting)}) o&apos;chiriladi. Bu amalni qaytarib bo&apos;lmaydi.
            </p>
            <p>
              Testlari, savol banklari yoki natijalari bor foydalanuvchini o&apos;chirib bo&apos;lmaydi — uni <strong>nofaol qiling</strong>: tizimga kira
              olmaydi, ma&apos;lumotlari esa saqlanadi.
            </p>
            {deleteCode === 'user_has_data' && deleting.is_active && (
              <Button variant="secondary" size="sm" onClick={deactivate}>
                Nofaol qilish
              </Button>
            )}
          </>
        )}
      </ConfirmModal>
    </div>
  );
}
