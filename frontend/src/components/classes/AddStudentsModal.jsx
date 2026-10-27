import { useMemo, useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { addStudents } from '../../api/classes';
import { Button, Modal, Textarea } from '../common';
import { useI18n } from '../../i18n';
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
  const { t, tx } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const parsed = useMemo(() => parseUsernames(text), [text]);
  const problem = parsed.overLimit
    ? t('classes.add.problemOver', { max: MAX_BATCH, n: parsed.names.length })
    : parsed.tooLong.length
      ? t('classes.add.problemLong', { max: USERNAME_MAX, name: parsed.tooLong[0].slice(0, 30) })
      : '';

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (parsed.names.length === 0) {
      setError(t('classes.add.errEmpty'));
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
      { key: 'added', text: t('classes.add.statAdded', { n: added }), tone: added > 0 ? 'success' : 'neutral' },
      { key: 'already', text: t('classes.add.statAlready', { n: already }), tone: 'neutral' },
    ];
    if (notFound.length) stats.push({ key: 'nf', text: t('classes.add.statNotFound', { n: notFound.length }), tone: 'warning' });
    if (notStudents.length) stats.push({ key: 'ns', text: t('classes.add.statNotStudents', { n: notStudents.length }), tone: 'warning' });
    resultBody = (
      <ResultSummaryPanel
        title={t('classes.add.resultTitle')}
        stats={stats}
        lists={[
          {
            key: 'not-found',
            title: t('classes.add.notFoundTitle'),
            description: t('classes.add.notFoundDesc'),
            items: notFound,
          },
          {
            key: 'not-students',
            title: t('classes.add.notStudentsTitle'),
            description: t('classes.add.notStudentsDesc'),
            items: notStudents,
          },
        ]}
      />
    );
    resultFooter = (
      <>
        {notFound.length > 0 && (
          <Button variant="secondary" onClick={() => again(notFound.join('\n'))}>
            {t('classes.add.retryNotFound')}
          </Button>
        )}
        <Button variant="secondary" onClick={() => again('')}>
          {t('classes.add.addMore')}
        </Button>
        <Button onClick={close}>{t('common.close')}</Button>
      </>
    );
  }

  const countText =
    parsed.names.length === 0
      ? t('classes.add.countNone')
      : parsed.duplicates
        ? t('classes.add.countDup', { n: parsed.names.length, dup: parsed.duplicates })
        : t('classes.add.count', { n: parsed.names.length });

  return (
    <Modal
      open
      onClose={close}
      title={result ? t('classes.add.titleResult', { name: className }) : t('classes.add.titleAdd', { name: className })}
      size="lg"
      closeOnBackdrop={false}
      footer={
        resultFooter || (
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="add-students-form" loading={busy} disabled={Boolean(problem)}>
              {t('classes.add.submit')}
            </Button>
          </>
        )
      }
    >
      {resultBody}
      <form id="add-students-form" hidden={Boolean(result)} onSubmit={submit} noValidate>
        <Textarea
          label={t('classes.add.fieldLabel')}
          rows={8}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          error={error || problem || undefined}
          placeholder={'oquvchi1\noquvchi2, oquvchi3'}
          hint={t('classes.add.fieldHint')}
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
            {tx('classes.add.note', {
              link: onOpenBulk ? (
                <button type="button" className="users-link" onClick={onOpenBulk} disabled={busy}>
                  {t('classes.add.noteLink')}
                </button>
              ) : (
                t('classes.add.noteLink')
              ),
            })}
          </span>
        </p>
      </form>
    </Modal>
  );
}
