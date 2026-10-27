import { useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { createUser } from '../../api/users';
import { Button, Input, Modal, Select } from '../common';
import { useI18n } from '../../i18n';
import { parseApiError } from '../../utils/extractApiError';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { validateNewUser } from '../../utils/userErrors';
import { ROLE_LABELS } from '../../utils/roles';
import './Users.css';

const FIELDS = ['username', 'first_name', 'last_name', 'email', 'phone', 'role', 'grade_level'];
/**
 * Admin: yangi foydalanuvchi. QAROR: parol maydoni YO'Q — backend parol qabul qilsa ham UI faqat avtomatik vaqtinchalik
 * parol oqimini beradi (admin parol bilmaydi/o'ylab topmaydi, har doim must_change_password). Muvaffaqiyatda `onCreated(user)`
 * ((user.temporary_password) bilan) — chaqiruvchi natija oynasini ko'rsatadi.
 */
export default function UserCreateModal({ onClose, onCreated }) {
  const { t, tx } = useI18n();
  const roleOptions = ['student', 'teacher', 'admin'].map((value) => ({ value, label: ROLE_LABELS[value] }));
  const gradeOptionList = gradeOptions(t('users.create.gradeNone'));
  const [values, setValues] = useState({ username: '', first_name: '', last_name: '', email: '', phone: '', role: 'student', grade_level: '' });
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
    try {
      const created = await createUser(payload);
      if (!created?.temporary_password) throw new Error(t('users.create.noPassword'));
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
      title={t('users.create.title')}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="user-create-form" loading={saving}>
            {t('users.create.submit')}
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
          label={t('users.create.login')}
          required
          value={values.username}
          onChange={set('username')}
          error={errors.username}
          maxLength={30}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          hint={t('users.create.loginHint')}
          data-autofocus
        />
        <Input label={t('users.create.firstName')} value={values.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={150} autoComplete="off" />
        <Input label={t('users.create.lastName')} value={values.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={150} autoComplete="off" />
        <Input className="span-2" label={t('users.create.email')} type="email" value={values.email} onChange={set('email')} error={errors.email} autoComplete="off" />
        <Input className="span-2" label={t('users.create.phone')} type="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={20} autoComplete="off" />
        <Select
          className="span-2"
          label={t('users.create.role')}
          required
          value={values.role}
          onChange={(role) => setValues((v) => ({ ...v, role }))}
          options={roleOptions}
          error={errors.role}
        />
        {values.role === 'student' && (
          <Select
            className="span-2"
            label={t('users.create.grade')}
            value={values.grade_level}
            onChange={(grade_level) => setValues((v) => ({ ...v, grade_level }))}
            options={gradeOptionList}
            error={errors.grade_level}
            hint={t('users.create.gradeHint')}
          />
        )}
        <p className="span-2 users-note" role="note">
          <FiInfo aria-hidden="true" />
          <span>{tx('users.create.note', { bold: <strong>{t('users.create.noteBold')}</strong> })}</span>
        </p>
      </form>
    </Modal>
  );
}
