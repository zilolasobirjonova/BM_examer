import { useEffect, useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAward, FiGlobe, FiKey, FiLayers, FiSave, FiSun, FiTrash2, FiUser } from 'react-icons/fi';
import { changePassword, requestTeacher, updateProfile } from '../api/auth';
import MyClasses from '../components/classes/MyClasses';
import ThemeRadioGroup from '../components/layout/ThemeRadioGroup';
import { Avatar, Badge, Button, ConfirmModal, Input, PageHeader, Select } from '../components/common';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { AVATAR_TYPES, validateAvatarFile } from '../utils/avatar';
import { extractApiError, parseApiError } from '../utils/extractApiError';
import { formatDate } from '../utils/formatDate';
import { gradeOptions, parseGrade } from '../utils/grades';
import { parseLanguageLevel } from '../utils/languageLevels';
import LanguageLevelFields from '../components/language/LanguageLevelFields';
import { fullName } from '../utils/labels';
import { MIN_PASSWORD_LENGTH, PASSWORD_FIELDS, validatePasswordChange } from '../utils/passwordRules';
import { ROLE_LABELS } from '../utils/roles';
import './Profile.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'avatar'];

function ProfileForm() {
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
    if (email && !EMAIL_RE.test(email)) next.email = "Email noto'g'ri formatda.";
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
      toast.success('Profil saqlandi');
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
      toast.success('Profil rasmi olib tashlandi');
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
        <FiUser aria-hidden="true" /> Shaxsiy ma&apos;lumotlar
      </h2>

      <div className="profile-id">
        <Avatar user={user} src={shownAvatar} size={72} />
        <div className="profile-id__text">
          <strong>{fullName(user)}</strong>
          <span>@{user.username}</span>
          <span>
            <Badge variant="primary">{ROLE_LABELS[user.role] || user.role}</Badge>{' '}
            <span className="profile-id__since">Ro&apos;yxatdan o&apos;tgan: {formatDate(user.created_at)}</span>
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
            Profil rasmi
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
            JPEG, PNG, GIF yoki WEBP, 5 MB gacha.
          </p>
          {errors.avatar && (
            <p id={`${fileId}-err`} className="field__error" role="alert">
              {errors.avatar}
            </p>
          )}
          {user.avatar && !picked && (
            <div>
              <Button variant="ghost" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={removeAvatar} loading={removing}>
                Rasmni olib tashlash
              </Button>
            </div>
          )}
        </div>

        <div className="form-grid">
          <Input label="Ism" value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="given-name" />
          <Input label="Familiya" value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="family-name" />
          <Input label="Email" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="email" />
          <Input label="Telefon" type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="tel" />
        </div>

        <div className="profile-form__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving}>
            Saqlash
          </Button>
        </div>
      </form>
    </section>
  );
}

const GRADE_OPTIONS = gradeOptions('Tanlanmagan');

// O'quvchi uchun: sinf darajasi (1-11 yoki tanlanmagan). Alohida kartada va alohida "Saqlash" bilan: shaxsiy ma'lumotlar formasiga
// (rasm yuklash, multipart) aralashmaydi. Teacher/admin uchun ko'rsatilmaydi (backend ularda null'dan boshqasini rad etadi).
function GradeCard() {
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
      toast.success(saved === null ? 'Sinf darajasi tozalandi' : `Sinf darajasi saqlandi: ${saved}-sinf`);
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
        <FiLayers aria-hidden="true" /> Sinf darajasi
      </h2>
      <p className="profile-hint">Faqat sizning darajangizdagi testlar ko&apos;rinadi. Daraja tanlanmagan bo&apos;lsa, darajali testlar ko&apos;rinmaydi.</p>
      <form className="profile-form" onSubmit={submit} noValidate>
        <Select
          label="Sinf darajasi"
          value={value}
          onChange={(v) => {
            setValue(v);
            setError('');
          }}
          options={GRADE_OPTIONS}
          error={error}
          disabled={saving}
        />
        <div className="profile-form__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving} disabled={!dirty}>
            Saqlash
          </Button>
          <Button variant="ghost" icon={<FiTrash2 aria-hidden="true" />} onClick={clear} disabled={saving || (current === null && !dirty)}>
            Tozalash
          </Button>
        </div>
      </form>
    </section>
  );
}

// O'quvchi uchun: Ingliz va Rus tili darajasi (A1..C1 yoki tanlanmagan). Sinf darajasi kabi alohida kartada va alohida "Saqlash" bilan.
function LanguageCard() {
  const { user, setUser } = useAuth();
  const current = { english_level: parseLanguageLevel(user.english_level), russian_level: parseLanguageLevel(user.russian_level) };
  const [values, setValues] = useState(current);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  if (user.role !== 'student') return null;

  const dirty = values.english_level !== current.english_level || values.russian_level !== current.russian_level;
  const hasAny = Boolean(current.english_level || current.russian_level);
  const save = async (next, okText) => {
    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      const updated = await updateProfile(next);
      setUser(updated);
      setValues({ english_level: parseLanguageLevel(updated.english_level), russian_level: parseLanguageLevel(updated.russian_level) });
      toast.success(okText);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      if (Object.keys(parsed.fieldErrors).length === 0) setMessage(parsed.message);
    } finally {
      setSaving(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    if (!saving && dirty) save(values, 'Til darajasi saqlandi');
  };
  const clear = () => {
    setValues({ english_level: '', russian_level: '' });
    save({ english_level: '', russian_level: '' }, 'Til darajasi tozalandi');
  };

  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-language" id="language">
      <h2 id="profile-language">
        <FiGlobe aria-hidden="true" /> Til darajasi
      </h2>
      <p className="profile-hint">Faqat sizning darajangizdagi til testlari ko&apos;rinadi. Daraja tanlanmagan bo&apos;lsa, darajali til testlari ko&apos;rinmaydi.</p>
      {message && (
        <p className="form-banner" role="alert">
          {message}
        </p>
      )}
      <form className="profile-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          <LanguageLevelFields
            idPrefix="profile"
            values={values}
            errors={errors}
            disabled={saving}
            onChange={(name, v) => {
              setValues((prev) => ({ ...prev, [name]: v }));
              setErrors((prev) => ({ ...prev, [name]: undefined }));
            }}
          />
        </div>
        <div className="profile-form__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving} disabled={!dirty}>
            Saqlash
          </Button>
          <Button variant="ghost" icon={<FiTrash2 aria-hidden="true" />} onClick={clear} disabled={saving || (!hasAny && !dirty)}>
            Tozalash
          </Button>
        </div>
      </form>
    </section>
  );
}

function PasswordForm() {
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
      toast.success("Parol o'zgartirildi");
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
        <FiKey aria-hidden="true" /> Parolni o&apos;zgartirish
      </h2>
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form className="profile-form" onSubmit={submit} noValidate>
        <Input
          label="Eski parol"
          type="password"
          required
          value={values.old}
          onChange={set('old')}
          error={errors.old_password}
          autoComplete="current-password"
        />
        <Input
          label="Yangi parol"
          type="password"
          required
          value={values.next}
          onChange={set('next')}
          error={errors.new_password}
          hint={`Kamida ${MIN_PASSWORD_LENGTH} ta belgi.`}
          autoComplete="new-password"
        />
        <Input
          label="Yangi parolni tasdiqlang"
          type="password"
          required
          value={values.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
          autoComplete="new-password"
        />
        <div className="profile-form__actions">
          <Button type="submit" icon={<FiKey aria-hidden="true" />} loading={saving}>
            Parolni o&apos;zgartirish
          </Button>
        </div>
      </form>
    </section>
  );
}

// O'quvchi uchun: o'qituvchi bo'lish so'rovi holati ('' | 'pending' | 'rejected'). Teacher/admin ko'rmaydi.
function TeacherRequestCard() {
  const { user, setUser, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  if (user.role !== 'student') return null;

  const state = user.teacher_request || '';
  const confirm = async () => {
    try {
      const updated = await requestTeacher();
      setUser(updated);
      toast.success("So'rovingiz yuborildi. Admin ko'rib chiqadi.");
    } catch (err) {
      if (parseApiError(err).code === 'already_requested') {
        // So'rov allaqachon yuborilgan (boshqa tab/qurilma): holatni serverdan yangilab, muloyim xabar beramiz.
        await refreshUser().catch(() => {}); // ATAYIN jim: quyida baribir xabar beriladi; profil keyingi yuklashda yangilanadi
        toast("So'rovingiz allaqachon yuborilgan, ko'rib chiqilmoqda.");
      } else {
        throw err;
      }
    }
    setOpen(false);
  };

  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-teacher">
      <h2 id="profile-teacher">
        <FiAward aria-hidden="true" /> O&apos;qituvchi bo&apos;lish
      </h2>
      {state === 'pending' ? (
        <p className="teacher-request__state">
          <Badge variant="warning">Kutilmoqda</Badge> <span>So&apos;rovingiz ko&apos;rib chiqilmoqda. Admin tasdiqlagach o&apos;qituvchi bo&apos;lasiz.</span>
        </p>
      ) : (
        <>
          {state === 'rejected' ? (
            <p className="teacher-request__state">
              <Badge variant="danger">Rad etilgan</Badge> <span>So&apos;rov rad etilgan. Xohlasangiz, qayta so&apos;rov yuborishingiz mumkin.</span>
            </p>
          ) : (
            <p>Testlar yaratish uchun o&apos;qituvchi bo&apos;lishni so&apos;rashingiz mumkin. So&apos;rovni admin tasdiqlaydi.</p>
          )}
          <Button variant="secondary" icon={<FiAward aria-hidden="true" />} onClick={() => setOpen(true)}>
            {state === 'rejected' ? "Qayta so'rash" : "O'qituvchi bo'lishni so'rash"}
          </Button>
        </>
      )}
      <ConfirmModal
        open={open}
        title="O'qituvchi bo'lishni so'rash"
        confirmLabel="So'rov yuborish"
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
        getErrorMessage={extractApiError}
      >
        <p>So&apos;rov adminga yuboriladi. Tasdiqlanguncha siz o&apos;quvchi sifatida qolasiz.</p>
      </ConfirmModal>
    </section>
  );
}

function AppearanceCard() {
  return (
    <section className="card profile-card profile-card--wide" aria-labelledby="profile-appearance">
      <h2 id="profile-appearance">
        <FiSun aria-hidden="true" /> Ko&apos;rinish
      </h2>
      <p className="profile-hint">Avto — qurilmangiz sozlamasiga (yorug&apos; / qorong&apos;i) mos keladi va u o&apos;zgarsa birga o&apos;zgaradi.</p>
      <ThemeRadioGroup label="Mavzu" />
    </section>
  );
}

export default function Profile() {
  useDocumentTitle('Profil');
  const { user } = useAuth();
  return (
    <div className="admin-page">
      <PageHeader title="Profil" description="Shaxsiy ma'lumotlaringiz va xavfsizlik sozlamalari." />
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
        <LanguageCard key={`lang-${user.id}-${user.english_level ?? ''}-${user.russian_level ?? ''}`} />
        <AppearanceCard />
        <TeacherRequestCard />
      </div>
    </div>
  );
}
