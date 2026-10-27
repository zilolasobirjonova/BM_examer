import { FiAlertTriangle } from 'react-icons/fi';
import { Button, CopyButton, Modal } from '../common';
import { useI18n } from '../../i18n';
import { credentialsMessage } from '../../utils/bulkStudents';
import './Users.css';

/**
 * Vaqtinchalik parol natijasi (parolni tiklash va yangi foydalanuvchi uchun BIR XIL oyna).
 * `account` = { username, full_name, temporary_password }. Parol faqat shu prop'da turadi: chaqiruvchi yopilganda
 * state'ni `null` qiladi -> parol xotiradan o'chadi (localStorage/log'ga yozilmaydi). Backdrop bosilishi yopmaydi
 * (parolni tasodifan yo'qotmaslik uchun); Esc va "Yopish" yopadi.
 */
export default function TemporaryPasswordModal({ account, title, intro, onClose }) {
  const { t, tx } = useI18n();
  const { username, full_name: fullName, temporary_password: password } = account;
  return (
    <Modal
      open
      onClose={onClose}
      title={title ?? t('users.temp.title')}
      closeOnBackdrop={false}
      footer={
        <Button onClick={onClose}>{t('common.close')}</Button>
      }
    >
      {intro && <p className="temp-pass__intro">{intro}</p>}
      <dl className="temp-pass__meta">
        <div>
          <dt>{t('users.temp.login')}</dt>
          <dd>
            <code>{username}</code>
          </dd>
        </div>
        {fullName && (
          <div>
            <dt>{t('users.temp.fullName')}</dt>
            <dd>{fullName}</dd>
          </div>
        )}
      </dl>

      <div className="temp-pass__box">
        <span className="temp-pass__label">{t('users.temp.label')}</span>
        {/* Fokus parolga tushadi (Enter tasodifan oynani yopmasin; ekran o'quvchi parolni o'qiydi). */}
        <code className="temp-pass__value" tabIndex={-1} data-autofocus data-testid="temp-password">
          {password}
        </code>
        <CopyButton text={password} label={t('users.temp.copyPass')} ariaLabel={t('users.temp.copyPassAria')} successMessage={t('users.temp.passCopied')} />
      </div>

      <p className="users-note users-note--warn temp-pass__warn" role="note">
        <FiAlertTriangle aria-hidden="true" />
        <span>{tx('users.temp.warn', { bold: <strong>{t('users.temp.warnBold')}</strong> })}</span>
      </p>

      <div className="temp-pass__share">
        <p className="temp-pass__share-title">{t('users.temp.shareTitle')}</p>
        <pre className="temp-pass__message">{credentialsMessage(account)}</pre>
        <CopyButton
          text={credentialsMessage(account)}
          label={t('users.temp.copyText')}
          ariaLabel={t('users.temp.copyTextAria')}
          successMessage={t('users.temp.textCopied')}
        />
      </div>
    </Modal>
  );
}
