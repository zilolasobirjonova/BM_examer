import { useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { createUser } from '../../api/users';
import { Button, Input, Modal, Select } from '../common';
import { parseApiError } from '../../utils/extractApiError';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { parseLanguageLevel } from '../../utils/languageLevels';
import LanguageLevelFields from '../language/LanguageLevelFields';
import { validateNewUser } from '../../utils/userErrors';
import { ROLE_LABELS } from '../../utils/roles';
import './Users.css';

const ROLE_OPTIONS = ['student', 'teacher', 'admin'].map((value) => ({ value, label: ROLE_LABELS[value] }));
const FIELDS = ['username', 'first_name', 'last_name', 'email', 'phone', 'role', 'grade_level', 'english_level', 'russian_level'];
const GRADE_OPTIONS = gradeOptions('Tanlanmagan');
/**
 * Admin: yangi foydalanuvchi. QAROR: parol maydoni YO'Q — backend parol qabul qilsa ham UI faqat avtomatik vaqtinchalik
 * parol oqimini beradi (admin parol bilmaydi/o'ylab topmaydi, har doim must_change_password). Muvaffaqiyatda `onCreated(user)`
 * ((user.temporary_password) bilan) — chaqiruvchi natija oynasini ko'rsatadi.
 */
export default function UserCreateModal({ onClose, onCreated }) {
  const [values, setValues] = useState({ username: '', first_name: '', last_name: '', email: '', phone: '', role: 'student', grade_level: '', english_level: '', russian_level: '' });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const local = validateNewUser(values);
    if (Object.keys(local).length) {
      setErrors(local);
      setBanner('');
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    const payload = { username: values.username.trim(), role: values.role };
    for (const k of ['first_name', 'last_name', 'email', 'phone']) {
      const v = values[k].trim();
      if (v) payload[k] = v;
    }
    // Daraja faqat o'quvchi uchun (backend boshqa rolda 400 beradi).
    const grade = values.role === 'student' ? parseGrade(values.grade_level) : null;
    if (grade !== null) payload.grade_level = grade;
    if (values.role === 'student') {
      for (const k of ['english_level', 'russian_level']) {
        const lvl = parseLanguageLevel(values[k]);
        if (lvl) payload[k] = lvl;
      }
    }
    try {
      const created = await createUser(payload);
      if (!created?.temporary_password) throw new Error('Server vaqtinchalik parol qaytarmadi.');
      onCreated(created);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !FIELDS.includes(k));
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
      title="Yangi foydalanuvchi"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Bekor qilish
          </Button>
          <Button type="submit" form="user-create-form" loading={saving}>
            Yaratish
          </Button>
        </>
      }
    >
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form id="user-create-form" className="form-grid" onSubmit={submit} noValidate>
        <Input
          className="span-2"
          label="Login"
          required
          value={values.username}
          onChange={set('username')}
          error={errors.username}
          maxLength={30}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          hint="3-30 belgi: lotin harflari, raqamlar va . _ -"
          data-autofocus
        />
        <Input label="Ism" value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="off" />
        <Input label="Familiya" value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="off" />
        <Input className="span-2" label="Email (ixtiyoriy)" type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="off" />
        <Input className="span-2" label="Telefon (ixtiyoriy)" type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="off" />
        <Select
          className="span-2"
          label="Rol"
          required
          value={values.role}
          onChange={(role) => setValues((v) => ({ ...v, role }))}
          options={ROLE_OPTIONS}
          error={errors.role}
        />
        {values.role === 'student' && (
          <Select
            className="span-2"
            label="Sinf darajasi (ixtiyoriy)"
            value={values.grade_level}
            onChange={(grade_level) => setValues((v) => ({ ...v, grade_level }))}
            options={GRADE_OPTIONS}
            error={errors.grade_level}
            hint="Darajali testlar faqat mos darajadagi o'quvchilarga ko'rinadi."
          />
        )}
        {values.role === 'student' && (
          <LanguageLevelFields
            idPrefix="create"
            values={values}
            errors={errors}
            onChange={(name, v) => setValues((prev) => ({ ...prev, [name]: v }))}
          />
        )}
        <p className="span-2 users-note" role="note">
          <FiInfo aria-hidden="true" />
          <span>
            Parolni siz kiritmaysiz: tizim avtomatik <strong>vaqtinchalik parol</strong> yaratadi va uni yaratgandan keyin bir marta ko&apos;rsatadi.
            Foydalanuvchi kirgach darhol o&apos;z parolini qo&apos;yishi shart.
          </span>
        </p>
      </form>
    </Modal>
  );
}
