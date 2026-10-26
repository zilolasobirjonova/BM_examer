import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiKey, FiLogOut } from 'react-icons/fi';
import AuthLayout from './AuthLayout';
import { changePassword } from '../../api/auth';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { parseApiError } from '../../utils/extractApiError';
import { MIN_PASSWORD_LENGTH, PASSWORD_FIELDS, validatePasswordChange } from '../../utils/passwordRules';
import { isKnownRole, roleHome } from '../../utils/roles';
import { useI18n } from '../../i18n';

/**
 * Majburiy parol almashtirish (`must_change_password=true`): layout'siz oddiy karta. ProtectedRoute boshqa har qanday
 * marshrutni shu yerga yo'naltiradi. Bayroq `false` bo'lsa (ixtiyoriy kirish) — Profil sahifasidagi parol bo'limiga o'tkaziladi
 * (u yerda xuddi shu forma qoidalari bor; ikki joyda ikki xil "ixtiyoriy" oqim saqlamaslik uchun).
 * Parollar faqat shu komponent state'ida turadi (unmount'da yo'qoladi), hech qayerga yozilmaydi.
 */
export default function ChangePassword() {
  const { t } = useI18n();
  useDocumentTitle(t('auth.changePassword.docTitle'));
  const { user, logout, clearPasswordChangeRequired } = useAuth();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const [values, setValues] = useState({ old: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Muvaffaqiyatdan keyin bayroq tushadi: `done` Profil'ga sakrab ketishni oldini oladi (navigate bosh sahifaga olib boradi).
  if (!done && !user?.must_change_password) return <Navigate to="/profile" replace />;

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving || loggingOut) return;
    const next = validatePasswordChange(values, { oldLabel: t('auth.changePassword.tempRequired') });
    if (Object.keys(next).length) {
      setErrors(next);
      setBanner('');
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    try {
      // changePassword() yangi access/refresh juftligini tokenStorage'ga o'zi yozadi (eskilari bekor qilingan).
      await changePassword(values.old, values.next);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const hasUnknown = Object.keys(parsed.fieldErrors).some((k) => !PASSWORD_FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || hasUnknown) setBanner(parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message);
      setSaving(false);
      return;
    }
    setDone(true); // navigate bilan BIR batch: bayroq tushishi Profil'ga redirect qilmaydi
    clearPasswordChangeRequired();
    toast.success(t('auth.changePassword.success'));
    navigate(isKnownRole(user.role) ? roleHome(user.role) : '/', { replace: true });
  };

  const onLogout = async () => {
    if (loggingOut || saving) return;
    setLoggingOut(true);
    try {
      await logout(); // user=null -> ProtectedRoute /login ga o'tkazadi
      toast.success(t('layout.user.loggedOut'));
    } finally {
      setLoggingOut(false);
    }
  };

  const name = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.username;

  return (
    <AuthLayout
      title={t('auth.changePassword.title')}
      subtitle={t('auth.changePassword.subtitle', { name })}
      footer={
        <Button variant="ghost" size="sm" icon={<FiLogOut aria-hidden="true" />} onClick={onLogout} loading={loggingOut} disabled={saving}>
          {t('layout.user.logout')}
        </Button>
      }
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        {banner && (
          <p className="form-alert" role="alert">
            {banner}
          </p>
        )}
        <Input
          label={t('auth.changePassword.oldLabel')}
          type="password"
          name="old_password"
          autoComplete="current-password"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- sahifaning yagona maqsadi shu forma; fokus birinchi maydonda
          autoFocus
          required
          value={values.old}
          onChange={set('old')}
          error={errors.old_password}
          hint={t('auth.changePassword.oldHint')}
        />
        <Input
          label={t('auth.changePassword.newLabel')}
          type="password"
          name="new_password"
          autoComplete="new-password"
          required
          value={values.next}
          onChange={set('next')}
          error={errors.new_password}
          hint={t('auth.changePassword.newHint', { min: MIN_PASSWORD_LENGTH })}
        />
        <Input
          label={t('auth.changePassword.confirmLabel')}
          type="password"
          name="confirm_password"
          autoComplete="new-password"
          required
          value={values.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
        />
        <Button type="submit" size="lg" fullWidth icon={<FiKey aria-hidden="true" />} loading={saving} disabled={loggingOut}>
          {t('auth.changePassword.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
