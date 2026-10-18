import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { LOGIN_FAILED_MESSAGE, parseApiError } from '../../utils/extractApiError';

export default function Login() {
  useDocumentTitle('Kirish');
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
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
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      // Muvaffaqiyatda AuthContext user'ni o'rnatadi va PublicOnlyRoute rolga mos sahifaga yo'naltiradi.
      const user = await login(form.username.trim(), form.password);
      toast.success(`Xush kelibsiz, ${user.first_name || user.username}!`);
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.status === 401) {
        // Xabar extractApiError'dan (no_active_account -> "Login yoki parol noto'g'ri."); boshqa 401 uchun ham xavfsiz matn.
        setFormError(parsed.code === 'no_active_account' ? parsed.message : LOGIN_FAILED_MESSAGE);
      } else {
        setFieldErrors(parsed.fieldErrors);
        setFormError(Object.keys(parsed.fieldErrors).length ? '' : parsed.message);
      }
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Tizimga kirish"
      subtitle="Hisobingizga kiring"
      footer={
        <>
          Hisobingiz yo&apos;qmi? <Link to="/register">Ro&apos;yxatdan o&apos;ting</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        )}
        <Input
          label="Login"
          name="username"
          autoComplete="username"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- sahifaning yagona maqsadi shu forma; fokus birinchi maydonda
          autoFocus
          required
          value={form.username}
          onChange={onChange}
          error={fieldErrors.username}
        />
        <Input
          label="Parol"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={onChange}
          error={fieldErrors.password}
        />
        <Button type="submit" size="lg" fullWidth loading={submitting}>
          Kirish
        </Button>
      </form>
    </AuthLayout>
  );
}
