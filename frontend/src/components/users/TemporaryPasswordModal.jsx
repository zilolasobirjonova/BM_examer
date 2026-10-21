import { FiAlertTriangle } from 'react-icons/fi';
import { Button, CopyButton, Modal } from '../common';
import { credentialsMessage } from '../../utils/bulkStudents';
import './Users.css';

/**
 * Vaqtinchalik parol natijasi (parolni tiklash va yangi foydalanuvchi uchun BIR XIL oyna).
 * `account` = { username, full_name, temporary_password }. Parol faqat shu prop'da turadi: chaqiruvchi yopilganda
 * state'ni `null` qiladi -> parol xotiradan o'chadi (localStorage/log'ga yozilmaydi). Backdrop bosilishi yopmaydi
 * (parolni tasodifan yo'qotmaslik uchun); Esc va "Yopish" yopadi.
 */
export default function TemporaryPasswordModal({ account, title = 'Vaqtinchalik parol', intro, onClose }) {
  const { username, full_name: fullName, temporary_password: password } = account;
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      closeOnBackdrop={false}
      footer={
        <Button onClick={onClose}>
          Yopish
        </Button>
      }
    >
      {intro && <p className="temp-pass__intro">{intro}</p>}
      <dl className="temp-pass__meta">
        <div>
          <dt>Login</dt>
          <dd>
            <code>{username}</code>
          </dd>
        </div>
        {fullName && (
          <div>
            <dt>F.I.Sh.</dt>
            <dd>{fullName}</dd>
          </div>
        )}
      </dl>

      <div className="temp-pass__box">
        <span className="temp-pass__label">Vaqtinchalik parol:</span>
        {/* Fokus parolga tushadi (Enter tasodifan oynani yopmasin; ekran o'quvchi parolni o'qiydi). */}
        <code className="temp-pass__value" tabIndex={-1} data-autofocus data-testid="temp-password">
          {password}
        </code>
        <CopyButton text={password} label="Parolni nusxalash" ariaLabel="Vaqtinchalik parolni nusxalash" successMessage="Parol nusxalandi" />
      </div>

      <p className="users-note users-note--warn temp-pass__warn" role="note">
        <FiAlertTriangle aria-hidden="true" />
        <span>
          <strong>Bu parol faqat bir marta ko&apos;rsatiladi.</strong> Oynani yopgach uni qayta ko&apos;ra olmaysiz (kerak bo&apos;lsa, parolni yana tiklang). Foydalanuvchi
          kirgach darhol o&apos;z parolini qo&apos;yishi kerak.
        </span>
      </p>

      <div className="temp-pass__share">
        <p className="temp-pass__share-title">Foydalanuvchiga uzatish uchun matn</p>
        <pre className="temp-pass__message">{credentialsMessage(account)}</pre>
        <CopyButton
          text={credentialsMessage(account)}
          label="Matnni nusxalash"
          ariaLabel="Foydalanuvchiga uzatish uchun matnni nusxalash"
          successMessage="Matn nusxalandi"
        />
      </div>
    </Modal>
  );
}
