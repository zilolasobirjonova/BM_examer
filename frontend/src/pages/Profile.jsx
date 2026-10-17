import { useEffect, useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiKey, FiSave, FiTrash2, FiUser } from 'react-icons/fi';
import { changePassword, updateProfile } from '../api/auth';
import { Avatar, Badge, Button, Input, PageHeader } from '../components/common';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { AVATAR_TYPES, validateAvatarFile } from '../utils/avatar';
import { parseApiError } from '../utils/extractApiError';
import { formatDate } from '../utils/formatDate';
import { fullName } from '../utils/labels';
import { ROLE_LABELS } from '../utils/roles';
import './Profile.css';

const MIN_PASSWORD_LENGTH = 8;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'avatar'];
const PASSWORD_FIELDS = ['old_password', 'new_password'];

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

function PasswordForm() {
  const [values, setValues] = useState({ old: '', next: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!values.old) next.old_password = 'Eski parolni kiriting.';
    if (!values.next) next.new_password = 'Yangi parolni kiriting.';
    else if (values.next.length < MIN_PASSWORD_LENGTH) next.new_password = `Yangi parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak.`;
    else if (values.next === values.old) next.new_password = 'Yangi parol eskisidan farq qilishi kerak.';
    if (!next.new_password && values.confirm !== values.next) next.confirm = 'Parollar mos kelmadi.';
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

export default function Profile() {
  useDocumentTitle('Profil');
  return (
    <div className="admin-page">
      <PageHeader title="Profil" description="Shaxsiy ma'lumotlaringiz va xavfsizlik sozlamalari." />
      <div className="profile-grid">
        <ProfileForm />
        <PasswordForm />
      </div>
    </div>
  );
}
