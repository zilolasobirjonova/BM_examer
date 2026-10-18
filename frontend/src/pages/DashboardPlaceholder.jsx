import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { formatDate } from '../utils/formatDate';
import { ROLE_LABELS } from '../utils/roles';
import './DashboardPlaceholder.css';

/** Bosqich 4/5/6 da to'ldiriladigan vaqtinchalik dashboard. */
export default function DashboardPlaceholder({ title, stage, description, actions = null }) {
  useDocumentTitle(title);
  const { user } = useAuth();
  const name = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;

  return (
    <div className="dash">
      <header className="dash__header">
        <h1>{title}</h1>
        <p>
          Xush kelibsiz, <strong>{name}</strong>!
        </p>
        {actions && <div className="dash__actions">{actions}</div>}
      </header>

      <div className="dash__grid">
        <section className="card" aria-labelledby="dash-profile">
          <h2 id="dash-profile">Profil</h2>
          <dl className="dash__dl">
            <dt>Login</dt>
            <dd>{user.username}</dd>
            <dt>Rol</dt>
            <dd>{ROLE_LABELS[user.role] || user.role}</dd>
            <dt>Email</dt>
            <dd>{user.email || '—'}</dd>
            <dt>Ro&apos;yxatdan o&apos;tgan</dt>
            <dd>{formatDate(user.created_at)}</dd>
          </dl>
        </section>

        <section className="card card--accent" aria-labelledby="dash-soon">
          <h2 id="dash-soon">Tez orada</h2>
          <p>{description}</p>
          <p className="dash__stage">Bu bo&apos;lim {stage} da to&apos;ldiriladi.</p>
        </section>
      </div>
    </div>
  );
}
