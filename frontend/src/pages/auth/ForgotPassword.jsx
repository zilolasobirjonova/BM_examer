import { Link } from 'react-router-dom';
import { FiMail, FiPhone, FiSend } from 'react-icons/fi';
import AuthLayout from './AuthLayout';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { getContacts } from '../../utils/contact';
import { useI18n } from '../../i18n';

/**
 * Parolni tiklash tushuntirishi. Parolni FAQAT administrator tiklaydi (vaqtinchalik parol beradi); email orqali tiklash YO'Q.
 * Admin aloqasi: build-time VITE_CONTACT_* (bo'sh bo'lsa blok chiqmaydi). `contacts` — testlar uchun.
 */
export default function ForgotPassword({ contacts = getContacts() }) {
  const { t } = useI18n();
  useDocumentTitle(t('auth.forgot.docTitle'));

  const items = [
    contacts.telegram && { key: 'tg', Icon: FiSend, kind: 'Telegram', ...contacts.telegram, external: true },
    contacts.email && { key: 'em', Icon: FiMail, kind: 'Email', ...contacts.email },
    contacts.phone && { key: 'ph', Icon: FiPhone, kind: t('auth.forgot.phone'), ...contacts.phone },
  ].filter(Boolean);

  return (
    <AuthLayout
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      footer={
        <Link to="/login" className="auth-link">
          {t('auth.forgot.back')}
        </Link>
      }
    >
      <div className="auth-info">
        <section aria-labelledby="forgot-student">
          <h2 id="forgot-student" className="auth-info__title">
            {t('auth.forgot.studentTitle')}
          </h2>
          <p className="auth-info__text">{t('auth.forgot.studentText')}</p>
        </section>
        <section aria-labelledby="forgot-teacher">
          <h2 id="forgot-teacher" className="auth-info__title">
            {t('auth.forgot.teacherTitle')}
          </h2>
          <p className="auth-info__text">{t('auth.forgot.teacherText')}</p>
        </section>
        {items.length > 0 && (
          <section aria-labelledby="forgot-contact">
            <h2 id="forgot-contact" className="auth-info__title">
              {t('auth.forgot.contactTitle')}
            </h2>
            <ul className="auth-contact">
              {items.map(({ key, Icon, kind, label, href, external }) => (
                <li key={key}>
                  <a className="auth-contact__item" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    <Icon aria-hidden="true" />
                    <span>
                      <span className="auth-contact__kind">{kind}</span> <strong>{label}</strong>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AuthLayout>
  );
}
