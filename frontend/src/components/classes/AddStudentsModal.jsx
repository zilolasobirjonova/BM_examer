import { useMemo, useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { addStudents } from '../../api/classes';
import { Button, Modal, Textarea } from '../common';
import { parseApiError } from '../../utils/extractApiError';
import { MAX_BATCH, USERNAME_MAX, parseUsernames } from '../../utils/classes';
import ResultSummaryPanel from './ResultSummaryPanel';
import '../users/Users.css';
import './Classes.css';

/**
 * Sinfga MAVJUD o'quvchilarni login (username) bo'yicha qo'shish.
 * Matn: yangi qator / vergul / probel bilan ajratilgan (Excel ustunini nusxalab qo'yish mumkin). Mijozda tozalanadi:
 * "@" olib tashlanadi, takrorlar bitta qoladi, limit (500) oldindan tekshiriladi. Yuborgach — NATIJA PANELI
 * (qo'shildi / allaqachon a'zo / topilmadi / o'quvchi emas); jadvalni yangilash uchun `onChanged` darhol chaqiriladi.
 */
export default function AddStudentsModal({ classId, className, onClose, onChanged, onOpenBulk }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const parsed = useMemo(() => parseUsernames(text), [text]);
  const problem = parsed.overLimit
    ? `Bir martada ko'pi bilan ${MAX_BATCH} ta o'quvchi qo'shish mumkin (hozir ${parsed.names.length} ta). Ro'yxatni bo'lib yuboring.`
    : parsed.tooLong.length
      ? `Username ${USERNAME_MAX} belgidan uzun bo'lmasligi kerak: ${parsed.tooLong[0].slice(0, 30)}…`
      : '';

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (parsed.names.length === 0) {
      setError("Kamida bitta username kiriting.");
      return;
    }
    if (problem) return;
    setBusy(true);
    setError('');
    try {
      const data = await addStudents(classId, { usernames: parsed.names });
      setResult(data);
      onChanged?.(data);
    } catch (err) {
      const p = parseApiError(err);
      setError(p.fieldErrors.usernames || p.fieldErrors.student_ids || p.message);
    } finally {
      setBusy(false);
    }
  };

  const again = (prefill) => {
    setResult(null);
    setText(prefill);
    setError('');
  };

  const close = () => {
    if (!busy) onClose();
  };

  let resultBody = null;
  let resultFooter = null;
  if (result) {
    const added = result.added ?? 0;
    const already = result.already_members ?? 0;
    const notFound = result.not_found ?? [];
    const notStudents = result.not_students ?? [];
    const stats = [
      { key: 'added', text: `${added} ta o'quvchi qo'shildi`, tone: added > 0 ? 'success' : 'neutral' },
      { key: 'already', text: `${already} ta allaqachon a'zo edi`, tone: 'neutral' },
    ];
    if (notFound.length) stats.push({ key: 'nf', text: `${notFound.length} ta username topilmadi`, tone: 'warning' });
    if (notStudents.length) stats.push({ key: 'ns', text: `${notStudents.length} ta foydalanuvchi o'quvchi emas`, tone: 'warning' });
    resultBody = (
      <ResultSummaryPanel
        title="Qo'shish natijasi"
        stats={stats}
        lists={[
          {
            key: 'not-found',
            title: 'Topilmagan username’lar',
            description: "Bunday login bilan foydalanuvchi yo'q: u hali ro'yxatdan o'tmagan yoki login xato yozilgan bo'lishi mumkin.",
            items: notFound,
          },
          {
            key: 'not-students',
            title: "O'quvchi bo'lmagan foydalanuvchilar",
            description: "Bu foydalanuvchilar o'qituvchi yoki admin: faqat o'quvchilarni sinfga qo'shish mumkin.",
            items: notStudents,
          },
        ]}
      />
    );
    resultFooter = (
      <>
        {notFound.length > 0 && (
          <Button variant="secondary" onClick={() => again(notFound.join('\n'))}>
            Topilmaganlarni qayta urinish
          </Button>
        )}
        <Button variant="secondary" onClick={() => again('')}>
          Yana qo&apos;shish
        </Button>
        <Button onClick={close}>Yopish</Button>
      </>
    );
  }

  const countText =
    parsed.names.length === 0
      ? 'Hozircha username kiritilmagan.'
      : `${parsed.names.length} ta username${parsed.duplicates ? `, ${parsed.duplicates} ta takror olib tashlandi` : ''}.`;

  return (
    <Modal
      open
      onClose={close}
      title={result ? `Natija: ${className}` : `O'quvchilarni qo'shish: ${className}`}
      size="lg"
      closeOnBackdrop={false}
      footer={
        resultFooter || (
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Bekor qilish
            </Button>
            <Button type="submit" form="add-students-form" loading={busy} disabled={Boolean(problem)}>
              Qo&apos;shish
            </Button>
          </>
        )
      }
    >
      {resultBody}
      <form id="add-students-form" hidden={Boolean(result)} onSubmit={submit} noValidate>
        <Textarea
          label="O'quvchilar logini (username)"
          rows={8}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          error={error || problem || undefined}
          placeholder={'oquvchi1\noquvchi2, oquvchi3'}
          hint="Har bir login yangi qatordan yoki vergul/probel bilan ajratiladi. Ro'yxatni (masalan, Excel ustunini) to'g'ridan-to'g'ri joylashtirishingiz mumkin."
          autoComplete="off"
          spellCheck={false}
          data-autofocus
        />
        <p className="add-students__count" aria-live="polite">
          {countText}
        </p>
        <p className="form-note-box add-students__note" role="note">
          <FiInfo aria-hidden="true" />
          <span>
            O&apos;quvchi hali ro&apos;yxatdan o&apos;tmagan bo&apos;lsa, uni o&apos;zi ro&apos;yxatdan o&apos;tkazing yoki{' '}
            {onOpenBulk ? (
              <button type="button" className="users-link" onClick={onOpenBulk} disabled={busy}>
                Excel/CSV fayldan yangi akkauntlar yarating
              </button>
            ) : (
              'Excel/CSV fayldan yangi akkauntlar yarating'
            )}
            .
          </span>
        </p>
      </form>
    </Modal>
  );
}
