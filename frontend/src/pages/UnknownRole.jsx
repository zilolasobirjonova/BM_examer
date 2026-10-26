import { useState } from 'react';
import { Button } from '../components/common';
import useAuth from '../hooks/useAuth';
import { useT } from '../i18n';
import useDocumentTitle from '../hooks/useDocumentTitle';
import './StatusPage.css';

/** Foydalanuvchi roli noma'lum (admin/teacher/student emas): cheksiz redirect o'rniga tushuntirish + chiqish. */
export default function UnknownRole() {
  const t = useT();
  useDocumentTitle(t('common.status.unknownRoleDocTitle'));
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const handleLogout = async () => {
    setBusy(true);
    await logout();
  };
  return (
    <section className="status-page">
      <p className="status-page__code">403</p>
      <h1>{t('common.status.unknownRoleTitle')}</h1>
      <p className="status-page__text">
        {t('common.status.unknownRoleText', { username: user?.username })}
      </p>
      <Button onClick={handleLogout} loading={busy}>
        {t('layout.user.logout')}
      </Button>
    </section>
  );
}
