import { useState } from 'react';
import { Button } from '../components/common';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import './StatusPage.css';

/** Foydalanuvchi roli noma'lum (admin/teacher/student emas): cheksiz redirect o'rniga tushuntirish + chiqish. */
export default function UnknownRole() {
  useDocumentTitle('Rol aniqlanmadi');
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const handleLogout = async () => {
    setBusy(true);
    await logout();
  };
  return (
    <section className="status-page">
      <p className="status-page__code">403</p>
      <h1>Rol aniqlanmadi</h1>
      <p className="status-page__text">
        Hisobingizga (@{user?.username}) tizim tanimaydigan rol berilgan, shuning uchun panelni ochib bo&apos;lmaydi.
        Administratorga murojaat qiling.
      </p>
      <Button onClick={handleLogout} loading={busy}>
        Chiqish
      </Button>
    </section>
  );
}
