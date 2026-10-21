import { useState } from 'react';
import { resetPassword } from '../../api/users';
import { ConfirmModal } from '../common';
import { resetErrorMessage } from '../../utils/userErrors';
import TemporaryPasswordModal from './TemporaryPasswordModal';

/**
 * Parolni tiklash oqimi: ConfirmModal -> (muvaffaqiyatda) vaqtinchalik parol oynasi.
 * `target` = { id, username, full_name? | first_name/last_name }. `onClose` oqimni tugatadi (parol xotiradan o'chadi).
 * `onDone` — muvaffaqiyatdan keyin darhol (ro'yxatni yangilash uchun).
 */
export default function ResetPasswordFlow({ target, onClose, onDone }) {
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
        title="Vaqtinchalik parol berildi"
        intro="Eski parol endi ishlamaydi va foydalanuvchi barcha qurilmalardan chiqarildi."
        onClose={onClose}
      />
    );
  }
  return (
    <ConfirmModal open danger title="Parolni tiklash" confirmLabel="Ha, parolni tiklash" onConfirm={confirm} onCancel={onClose} getErrorMessage={resetErrorMessage}>
      <p>
        <strong>@{target.username}</strong>
        {display ? ` (${display})` : ''} uchun yangi vaqtinchalik parol yaratiladi.
      </p>
      <p>Eski parol ishlamay qoladi, foydalanuvchi tizimdan chiqariladi va keyingi kirishda yangi parol qo&apos;yishi shart bo&apos;ladi. Yangi parol faqat bir marta ko&apos;rsatiladi.</p>
    </ConfirmModal>
  );
}
