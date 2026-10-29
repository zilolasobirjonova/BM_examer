import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Select from '../../components/common/Select';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { parseApiError } from '../../utils/extractApiError';
import { gradeOptions, parseGrade } from '../../utils/grades';
import { useI18n } from '../../i18n';

const INITIAL = {
  username: '',
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  password: '',
  password2: '',
  role: 'student',
  grade_level: '',
};

export default function Register() {
  const { t, tx } = useI18n();
  useDocumentTitle(t('auth.register.docTitle'));
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(INITIAL);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const roleOptions = [
    { value: 'student', title: t('auth.register.roleStudent'), hint: t('auth.register.roleStudentHint') },
    { value: 'teacher', title: t('auth.register.roleTeacher'), hint: t('auth.register.roleTeacherHint') },
  ];
  const gradeOpts = gradeOptions(t('auth.register.gradeNone'));

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((errs) => ({ ...errs, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.username.trim()) errors.username = t('auth.login.usernameRequired');
    if (!form.password) errors.password = t('auth.login.passwordRequired');
    else if (form.password !== form.password2) errors.password2 = t('auth.register.passwordsMismatch');
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;

    const payload = { username: form.username.trim(), password: form.password, role: form.role };
    // Daraja faqat o'quvchi uchun (o'qituvchi so'rovi ham o'quvchi sifatida boshlanadi, lekin darajasi unga kerak emas).
    const grade = form.role === 'student' ? parseGrade(form.grade_level) : null;
    if (grade !== null) payload.grade_level = grade;
    for (const key of ['first_name', 'last_name', 'email', 'phone']) {
      if (form[key].trim()) payload[key] = form[key].trim();
    }

    setSubmitting(true);
    let teacherRequested = false;
    try {
      const created = await register(payload);
      // Backend 'teacher' yuborilsa ham akkauntni STUDENT qiladi va teacher_request='pending' qo'yadi.
      teacherRequested = form.role === 'teacher' || created?.teacher_request === 'pending';
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(parsed.fieldErrors);
      setFormError(Object.keys(parsed.fieldErrors).length ? t('auth.register.fixErrors') : parsed.message);
      setSubmitting(false);
      return;
    }

    // Ro'yxatdan o'tdi -> avtomatik kirish. Muvaffaqiyatda PublicOnlyRoute rolga mos panelga yo'naltiradi.
    try {
      await login(payload.username, payload.password);
      if (teacherRequested) {
        toast.success(t('auth.register.successTeacher'), { duration: 8000 });
      } else {
        toast.success(t('auth.register.success'));
      }
    } catch {
      toast.success(
        teacherRequested
          ? t('auth.register.successLoginTeacher')
          : t('auth.register.successLogin'),
        { duration: teacherRequested ? 8000 : undefined },
      );
      navigate('/login', { replace: true });
    }
  };

  return (
    <AuthLayout
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={tx('auth.register.haveAccount', { link: <Link to="/login">{t('auth.register.loginLink')}</Link> })}
    >
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        )}

        <fieldset className="role-picker">
          <legend>{t('auth.register.roleLegend')}</legend>
          <div className="role-picker__options">
            {roleOptions.map((opt) => (
              <label key={opt.value} className="role-option">
                <input
                  type="radio"
                  name="role"
                  value={opt.value}
                  checked={form.role === opt.value}
                  onChange={onChange}
                  aria-describedby={opt.value === 'teacher' && form.role === 'teacher' ? 'role-teacher-note' : undefined}
                />
                <span className="role-option__box">
                  <strong>{opt.title}</strong>
                  <span>{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {form.role === 'teacher' && (
            <p className="role-note" id="role-teacher-note">
              {t('auth.register.teacherNote')}
            </p>
          )}
          {fieldErrors.role && (
            <p className="field__error" role="alert">
              {fieldErrors.role}
            </p>
          )}
        </fieldset>

        <Input
          label={t('auth.register.username')}
          name="username"
          autoComplete="username"
          required
          value={form.username}
          onChange={onChange}
          error={fieldErrors.username}
        />
        <div className="auth-form__row">
          <Input
            label={t('auth.register.firstName')}
            name="first_name"
            autoComplete="given-name"
            value={form.first_name}
            onChange={onChange}
            error={fieldErrors.first_name}
          />
          <Input
            label={t('auth.register.lastName')}
            name="last_name"
            autoComplete="family-name"
            value={form.last_name}
            onChange={onChange}
            error={fieldErrors.last_name}
          />
        </div>
        <Input
          label={t('auth.register.email')}
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={onChange}
          error={fieldErrors.email}
        />
        <Input
          label={t('auth.register.phone')}
          name="phone"
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={onChange}
          error={fieldErrors.phone}
        />
        {form.role === 'student' && (
          <Select
            label={t('auth.register.grade')}
            name="grade_level"
            value={form.grade_level}
            onChange={(value) => onChange({ target: { name: 'grade_level', value } })}
            options={gradeOpts}
            error={fieldErrors.grade_level}
            hint={t('auth.register.gradeHint')}
          />
        )}
        <Input
          label={t('auth.register.password')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={onChange}
          error={fieldErrors.password}
        />
        <Input
          label={t('auth.register.password2')}
          name="password2"
          type="password"
          autoComplete="new-password"
          required
          value={form.password2}
          onChange={onChange}
          error={fieldErrors.password2}
        />
        <p className="auth-legal">
          {tx('public.legal.registerAgree', {
            terms: <Link to="/terms" target="_blank" rel="noopener">{t('public.legal.link.terms')}</Link>,
            privacy: <Link to="/privacy" target="_blank" rel="noopener">{t('public.legal.link.privacy')}</Link>,
          })}
        </p>
        <Button type="submit" size="lg" fullWidth loading={submitting}>
          {t('auth.register.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
