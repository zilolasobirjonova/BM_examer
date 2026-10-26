import { useEffect, useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAward, FiKey, FiLayers, FiSave, FiSun, FiTrash2, FiUser } from 'react-icons/fi';
import { changePassword, requestTeacher, updateProfile } from '../api/auth';
import MyClasses from '../components/classes/MyClasses';
import SchemeRadioGroup from '../components/layout/SchemeRadioGroup';
import ThemeRadioGroup from '../components/layout/ThemeRadioGroup';
import { Avatar, Badge, Button, ConfirmModal, Input, PageHeader, Select } from '../components/common';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { AVATAR_TYPES, validateAvatarFile } from '../utils/avatar';
import { extractApiError, parseApiError } from '../utils/extractApiError';
import { formatDate } from '../utils/formatDate';
import { gradeOptions, parseGrade } from '../utils/grades';
import { fullName } from '../utils/labels';
import { MIN_PASSWORD_LENGTH, PASSWORD_FIELDS, validatePasswordChange } from '../utils/passwordRules';
import { ROLE_LABELS } from '../utils/roles';
import LanguageSwitcher from '../components/layout/LanguageSwitcher';
import { useI18n } from '../i18n';
import './Profile.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'avatar'];

function ProfileForm() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const fileId = useId();
  const fileRef = useRef(null);
  const [values, setValues] = useState({
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    email: user.email || '',
    phone: user.phone || '',
  });
  const [picked, setPicked] = useState(null); // { file, url }
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  // Tanlangan rasm uchun vaqtinchalik URL'ni bo'shatamiz (xotira oqishi yo'q).
  useEffect(() => {
    const url = picked?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [picked]);

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const clearFile = () => {
    setPicked(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPicked(null);
      return;
    }
    const problem = validateAvatarFile(file);
    if (problem) {
      setErrors((prev) => ({ ...prev, avatar: problem }));
      clearFile();
      return;
    }
    setErrors((prev) => ({ ...prev, avatar: undefined }));
    setPicked({ file, url: URL.createObjectURL(file) });
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    const email = values.email.trim();
    if (email && !EMAIL_RE.test(email)) next.email = t('profile.emailInvalid');
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    const fields = { first_name: values.first_name.trim(), last_name: values.last_name.trim(), email, phone: values.phone.trim() };
    let payload = fields;
    if (picked) {
      payload = new FormData();
      Object.entries(fields).forEach(([k, v]) => payload.append(k, v));
      payload.append('avatar', picked.file);
    }
    try {
      const updated = await updateProfile(payload);
      setUser(updated);
      clearFile();
      toast.success(t('profile.saved'));
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !PROFILE_FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || hasUnknown) setBanner(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  const removeAvatar = async () => {
    setRemoving(true);
    setBanner('');
    try {
      const updated = await updateProfile({ avatar: null });
      setUser(updated);
      toast.success(t('profile.avatarRemoved'));
    } catch (err) {
      setBanner(parseApiError(err).message);
    } finally {
      setRemoving(false);
    }
  };

  const shownAvatar = picked ? picked.url : user.avatar;

  return (
    <section className="card profile-card" aria-labelledby="profile-info">
      <h2 id="profile-info">
        <FiUser aria-hidden="true" /> {t('profile.personal')}
      </h2>

      <div className="profile-id">
        <Avatar user={user} src={shownAvatar} size={72} />
        <div className="profile-id__text">
          <strong>{fullName(user)}</strong>
          <span>@{user.username}</span>
          <span>
            <Badge variant="primary">{ROLE_LABELS[user.role] || user.role}</Badge>{' '}
            <span className="profile-id__since">{t('profile.registered', { date: formatDate(user.created_at) })}</span>
          </span>
        </div>
      </div>

      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}

      <form className="profile-form" onSubmit={submit} noValidate>
        <div className="field profile-form__file">
          <label className="field__label" htmlFor={fileId}>
            {t('profile.avatar')}
          </label>
          <input
            ref={fileRef}
            id={fileId}
            type="file"
            className="profile-file"
            accept={AVATAR_TYPES.join(',')}
            onChange={onFile}
            aria-invalid={errors.avatar ? 'true' : undefined}
            aria-describedby={`${fileId}-hint${errors.avatar ? ` ${fileId}-err` : ''}`}
          />
          <p id={`${fileId}-hint`} className="field__hint">
            {t('profile.avatarHint')}
          </p>
          {errors.avatar && (
            <p id={`${fileId}-err`} className="field__error" role="alert">
              {errors.avatar}
            </p>
          )}
          {user.avatar && !picked && (
            <div>
              <Button variant="ghost" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={removeAvatar} loading={removing}>
                {t('profile.avatarRemove')}
              </Button>
            </div>
          )}
        </div>

        <div className="form-grid">
          <Input label={t('profile.firstName')} value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="given-name" />
          <Input label={t('profile.lastName')} value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="family-name" />
          <Input label={t('profile.email')} type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="email" />
          <Input label={t('profile.phone')} type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="tel" />
        </div>

        <div className="profile-form__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </section>
  );
}

// O'quvchi uchun: sinf darajasi (1-11 yoki tanlanmagan). Alohida kartada va alohida "Saqlash" bilan: shaxsiy ma'lumotlar formasiga
// (rasm yuklash, multipart) aralashmaydi. Teacher/admin uchun ko'rsatilmaydi (backend ularda null'dan boshqasini rad etadi).
function GradeCard() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const current = parseGrade(user.grade_level);
  const [value, setValue] = useState(current === null ? '' : String(current));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (user.role !== 'student') return null;

  const dirty = value !== (current === null ? '' : String(current));
  const save = async (next) => {
    setSaving(true);
    setError('');
    try {
      const updated = await updateProfile({ grade_level: next });
      setUser(updated);
      const saved = parseGrade(updated.grade_level);
      setValue(saved === null ? '' : String(saved));
      toast.success(saved === null ? t('profile.gradeCleared') : t('profile.gradeSaved', { grade: t('grades.single', { n: saved }) }));
    } catch (err) {
      const parsed = parseApiError(err);
      setError(parsed.fieldErrors.grade_level || parsed.message);
    } finally {
      setSaving(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    if (!saving && dirty) save(parseGrade(value));
  };
  const clear = () => {
    setValue('');
    save(null);
  };

  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-grade" id="grade">
      <h2 id="profile-grade">
        <FiLayers aria-hidden="true" /> {t('profile.grade')}
      </h2>
      <p className="profile-hint">{t('profile.gradeHint')}</p>
      <form className="profile-form" onSubmit={submit} noValidate>
        <Select
          label={t('profile.grade')}
          value={value}
          onChange={(v) => {
            setValue(v);
            setError('');
          }}
          options={gradeOptions(t('profile.gradeNone'))}
          error={error}
          disabled={saving}
        />
        <div className="profile-form__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving} disabled={!dirty}>
            {t('common.save')}
          </Button>
          <Button variant="ghost" icon={<FiTrash2 aria-hidden="true" />} onClick={clear} disabled={saving || (current === null && !dirty)}>
            {t('grades.picker.clear')}
          </Button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm() {
  const { t } = useI18n();
  const [values, setValues] = useState({ old: '', next: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = validatePasswordChange(values);
    if (Object.keys(next).length) {
      setErrors(next);
      setBanner('');
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    try {
      // changePassword() yangi access/refresh juftligini tokenStorage'ga o'zi yozadi: sessiya uzilmaydi.
      await changePassword(values.old, values.next);
      setValues({ old: '', next: '', confirm: '' });
      toast.success(t('profile.passwordChanged'));
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !PASSWORD_FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || hasUnknown) setBanner(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card profile-card" aria-labelledby="profile-password">
      <h2 id="profile-password">
        <FiKey aria-hidden="true" /> {t('profile.password')}
      </h2>
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form className="profile-form" onSubmit={submit} noValidate>
        <Input
          label={t('profile.oldPassword')}
          type="password"
          required
          value={values.old}
          onChange={set('old')}
          error={errors.old_password}
          autoComplete="current-password"
        />
        <Input
          label={t('profile.newPassword')}
          type="password"
          required
          value={values.next}
          onChange={set('next')}
          error={errors.new_password}
          hint={t('profile.newPasswordHint', { min: MIN_PASSWORD_LENGTH })}
          autoComplete="new-password"
        />
        <Input
          label={t('auth.changePassword.confirmLabel')}
          type="password"
          required
          value={values.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
          autoComplete="new-password"
        />
        <div className="profile-form__actions">
          <Button type="submit" icon={<FiKey aria-hidden="true" />} loading={saving}>
            {t('profile.password')}
          </Button>
        </div>
      </form>
    </section>
  );
}

// O'quvchi uchun: o'qituvchi bo'lish so'rovi holati ('' | 'pending' | 'rejected'). Teacher/admin ko'rmaydi.
function TeacherRequestCard() {
  const { t } = useI18n();
  const { user, setUser, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  if (user.role !== 'student') return null;

  const state = user.teacher_request || '';
  const confirm = async () => {
    try {
      const updated = await requestTeacher();
      setUser(updated);
      toast.success(t('profile.teacher.sent'));
    } catch (err) {
      if (parseApiError(err).code === 'already_requested') {
        // So'rov allaqachon yuborilgan (boshqa tab/qurilma): holatni serverdan yangilab, muloyim xabar beramiz.
        await refreshUser().catch(() => {}); // ATAYIN jim: quyida baribir xabar beriladi; profil keyingi yuklashda yangilanadi
        toast(t('profile.teacher.alreadySent'));
      } else {
        throw err;
      }
    }
    setOpen(false);
  };

  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-teacher">
      <h2 id="profile-teacher">
        <FiAward aria-hidden="true" /> {t('profile.teacher.title')}
      </h2>
      {state === 'pending' ? (
        <p className="teacher-request__state">
          <Badge variant="warning">{t('profile.teacher.pendingBadge')}</Badge> <span>{t('profile.teacher.pendingText')}</span>
        </p>
      ) : (
        <>
          {state === 'rejected' ? (
            <p className="teacher-request__state">
              <Badge variant="danger">{t('profile.teacher.rejectedBadge')}</Badge> <span>{t('profile.teacher.rejectedText')}</span>
            </p>
          ) : (
            <p>{t('profile.teacher.intro')}</p>
          )}
          <Button variant="secondary" icon={<FiAward aria-hidden="true" />} onClick={() => setOpen(true)}>
            {state === 'rejected' ? t('profile.teacher.reRequest') : t('profile.teacher.request')}
          </Button>
        </>
      )}
      <ConfirmModal
        open={open}
        title={t('profile.teacher.request')}
        confirmLabel={t('profile.teacher.send')}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
        getErrorMessage={extractApiError}
      >
        <p>{t('profile.teacher.confirmText')}</p>
      </ConfirmModal>
    </section>
  );
}

function AppearanceCard() {
  const { t } = useI18n();
  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-appearance">
      <h2 id="profile-appearance">
        <FiSun aria-hidden="true" /> {t('profile.appearance.title')}
      </h2>
      <p className="theme-group-label" id="profile-language-heading">
        {t('layout.language.heading')}
      </p>
      <div role="group" aria-labelledby="profile-language-heading">
        <LanguageSwitcher variant="radios" className="lang-radios" />
      </div>
      <p className="profile-hint">{t('layout.language.hint')}</p>
      <div className="profile-appearance__gap" />
      <p className="profile-hint">{t('profile.appearance.modeHint')}</p>
      <ThemeRadioGroup heading />
      <div className="profile-appearance__gap" />
      <p className="profile-hint">{t('profile.appearance.schemeHint')}</p>
      <SchemeRadioGroup heading />
    </section>
  );
}

export default function Profile() {
  const { t } = useI18n();
  useDocumentTitle(t('layout.user.profile'));
  const { user } = useAuth();
  return (
    <div className="admin-page">
      <PageHeader title={t('layout.user.profile')} description={t('profile.description')} />
      <div className="profile-grid">
        {/* key={user.id}: boshqa tab akkauntni almashtirsa (storage event) forma eski foydalanuvchi qiymatlarini ushlab qolmasin */}
        <ProfileForm key={user.id} />
        <PasswordForm key={`pw-${user.id}`} />
        {user.role === 'student' && (
          <div className="card profile-card profile-card--wide">
            <MyClasses />
          </div>
        )}
        <GradeCard key={`grade-${user.id}-${user.grade_level ?? 'x'}`} />
        <AppearanceCard />
        <TeacherRequestCard />
      </div>
    </div>
  );
}
