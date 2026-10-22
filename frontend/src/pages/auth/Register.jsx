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
import { parseLanguageLevel } from '../../utils/languageLevels';
import LanguageLevelFields from '../../components/language/LanguageLevelFields';

const ROLE_OPTIONS = [
  { value: 'student', title: "O'quvchi", hint: 'Testlarni yechadi' },
  { value: 'teacher', title: "O'qituvchi bo'lish uchun so'rov yuborish", hint: 'Admin tasdiqlaydi' },
];

const GRADE_OPTIONS = gradeOptions("Hozircha tanlamayman");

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
  english_level: '',
  russian_level: '',
};

export default function Register() {
  useDocumentTitle("Ro'yxatdan o'tish");
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(INITIAL);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((errs) => ({ ...errs, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.username.trim()) errors.username = 'Login kiritilishi shart.';
    if (!form.password) errors.password = 'Parol kiritilishi shart.';
    else if (form.password !== form.password2) errors.password2 = 'Parollar mos kelmadi.';
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;

    const payload = { username: form.username.trim(), password: form.password, role: form.role };
    // Daraja faqat o'quvchi uchun (o'qituvchi so'rovi ham o'quvchi sifatida boshlanadi, lekin darajasi unga kerak emas).
    const grade = form.role === 'student' ? parseGrade(form.grade_level) : null;
    if (grade !== null) payload.grade_level = grade;
    if (form.role === 'student') {
      for (const key of ['english_level', 'russian_level']) {
        const lvl = parseLanguageLevel(form[key]);
        if (lvl) payload[key] = lvl;
      }
    }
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
      setFormError(Object.keys(parsed.fieldErrors).length ? 'Maydonlardagi xatolarni tuzating.' : parsed.message);
      setSubmitting(false);
      return;
    }

    // Ro'yxatdan o'tdi -> avtomatik kirish. Muvaffaqiyatda PublicOnlyRoute rolga mos panelga yo'naltiradi.
    try {
      await login(payload.username, payload.password);
      if (teacherRequested) {
        toast.success("Ro'yxatdan o'tdingiz. O'qituvchi bo'lish so'rovingiz yuborildi: hozircha o'quvchi sifatida kirdingiz, admin tasdiqlagach o'qituvchi bo'lasiz.", { duration: 8000 });
      } else {
        toast.success("Ro'yxatdan o'tdingiz. Xush kelibsiz!");
      }
    } catch {
      toast.success(
        teacherRequested
          ? "Ro'yxatdan o'tdingiz, o'qituvchi so'rovingiz yuborildi. Endi tizimga kiring (admin tasdiqlagach o'qituvchi bo'lasiz)."
          : "Ro'yxatdan o'tdingiz. Endi tizimga kiring.",
        { duration: teacherRequested ? 8000 : undefined },
      );
      navigate('/login', { replace: true });
    }
  };

  return (
    <AuthLayout
      title="Ro'yxatdan o'tish"
      subtitle="Yangi hisob yarating"
      footer={
        <>
          Hisobingiz bormi? <Link to="/login">Kirish</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        )}

        <fieldset className="role-picker">
          <legend>Men —</legend>
          <div className="role-picker__options">
            {ROLE_OPTIONS.map((opt) => (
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
              Dastlab o&apos;quvchi sifatida kirasiz; admin tasdiqlagach o&apos;qituvchi bo&apos;lasiz.
            </p>
          )}
          {fieldErrors.role && (
            <p className="field__error" role="alert">
              {fieldErrors.role}
            </p>
          )}
        </fieldset>

        <Input
          label="Login"
          name="username"
          autoComplete="username"
          required
          value={form.username}
          onChange={onChange}
          error={fieldErrors.username}
        />
        <div className="auth-form__row">
          <Input
            label="Ism"
            name="first_name"
            autoComplete="given-name"
            value={form.first_name}
            onChange={onChange}
            error={fieldErrors.first_name}
          />
          <Input
            label="Familiya"
            name="last_name"
            autoComplete="family-name"
            value={form.last_name}
            onChange={onChange}
            error={fieldErrors.last_name}
          />
        </div>
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={onChange}
          error={fieldErrors.email}
        />
        <Input
          label="Telefon"
          name="phone"
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={onChange}
          error={fieldErrors.phone}
        />
        {form.role === 'student' && (
          <Select
            label="Sinf darajasi"
            name="grade_level"
            value={form.grade_level}
            onChange={(value) => onChange({ target: { name: 'grade_level', value } })}
            options={GRADE_OPTIONS}
            error={fieldErrors.grade_level}
            hint="Ixtiyoriy. Faqat sizning darajangizdagi testlar ko'rinadi; keyin Profilda o'zgartirishingiz mumkin."
          />
        )}
        {form.role === 'student' && (
          <LanguageLevelFields
            idPrefix="register"
            values={form}
            errors={fieldErrors}
            onChange={(name, value) => onChange({ target: { name, value } })}
            hints={{ english_level: "Ixtiyoriy. Faqat shu darajadagi til testlari ko'rinadi." }}
          />
        )}
        <Input
          label="Parol"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={onChange}
          error={fieldErrors.password}
        />
        <Input
          label="Parolni takrorlang"
          name="password2"
          type="password"
          autoComplete="new-password"
          required
          value={form.password2}
          onChange={onChange}
          error={fieldErrors.password2}
        />
        <Button type="submit" size="lg" fullWidth loading={submitting}>
          Ro&apos;yxatdan o&apos;tish
        </Button>
      </form>
    </AuthLayout>
  );
}
