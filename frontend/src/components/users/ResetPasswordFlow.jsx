import { useState } from 'react';
import { resetPassword } from '../../api/users';
import { ConfirmModal } from '../common';
import { useI18n } from '../../i18n';
import { resetErrorMessage } from '../../utils/userErrors';
import TemporaryPasswordModal from './TemporaryPasswordModal';

/**
 * Parolni tiklash oqimi: ConfirmModal -> (muvaffaqiyatda) vaqtinchalik parol oynasi.
 * `target` = { id, username, full_name? | first_name/last_name }. `onClose` oqimni tugatadi (parol xotiradan o'chadi).
 * `onDone` — muvaffaqiyatdan keyin darhol (ro'yxatni yangilash uchun).
 */
export default function ResetPasswordFlow({ target, onClose, onDone }) {
  const { t, tx } = useI18n();
  const [result, setResult] = useState(null);
  const display = target.full_name || `${target.first_name || ''} ${target.last_name || ''}`.trim();

  const confirm = async () => {
    const data = await resetPassword(target.id);
    setResult(data);
    onDone?.(data);
  };

  if (result) {
    return (
      <TemporaryPasswordModal
        account={{ username: result.username || target.username, full_name: result.full_name || display, temporary_password: result.temporary_password }}
        title={t('users.reset.doneTitle')}
        intro={t('users.reset.doneIntro')}
        onClose={onClose}
      />
    );
  }
  return (
    <ConfirmModal open danger title={t('users.reset.title')} confirmLabel={t('users.reset.confirm')} onConfirm={confirm} onCancel={onClose} getErrorMessage={resetErrorMessage}>
      <p>
        {tx('users.reset.body1', {
          who: (
            <>
              <strong>@{target.username}</strong>
              {display ? ` (${display})` : ''}
            </>
          ),
        })}
      </p>
      <p>{t('users.reset.body2')}</p>
    </ConfirmModal>
  );
}
