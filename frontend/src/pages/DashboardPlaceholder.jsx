import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { formatDate } from '../utils/formatDate';
import { ROLE_LABELS } from '../utils/roles';
import { useI18n } from '../i18n';
import './DashboardPlaceholder.css';

/** Bosqich 4/5/6 da to'ldiriladigan vaqtinchalik dashboard. */
export default function DashboardPlaceholder({ title, stage, description, actions = null }) {
  useDocumentTitle(title);
  const { user } = useAuth();
  const { t, tx } = useI18n();
  const name = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;

  return (
    <div className="dash">
      <header className="dash__header">
        <h1>{title}</h1>
        <p>
          {tx('common.dash.welcome', { name: <strong>{name}</strong> })}
        </p>
        {actions && <div className="dash__actions">{actions}</div>}
      </header>

      <div className="dash__grid">
        <section className="card" aria-labelledby="dash-profile">
          <h2 id="dash-profile">{t('common.dash.profile')}</h2>
          <dl className="dash__dl">
            <dt>{t('common.dash.login')}</dt>
            <dd>{user.username}</dd>
            <dt>{t('common.dash.role')}</dt>
            <dd>{ROLE_LABELS[user.role] || user.role}</dd>
            <dt>{t('common.dash.email')}</dt>
            <dd>{user.email || '—'}</dd>
            <dt>{t('common.dash.registered')}</dt>
            <dd>{formatDate(user.created_at)}</dd>
          </dl>
        </section>

        <section className="card card--accent" aria-labelledby="dash-soon">
          <h2 id="dash-soon">{t('common.dash.soon')}</h2>
          <p>{description}</p>
          <p className="dash__stage">{t('common.dash.stage', { stage })}</p>
        </section>
      </div>
    </div>
  );
}
