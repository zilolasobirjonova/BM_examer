import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiLock, FiSave } from 'react-icons/fi';
import { assignTest } from '../../api/tests';
import { Button, ConfirmModal } from '../common';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import { ACCESS_CLASSES, ACCESS_CODE, assignPayload, assignedClassNames, pickAccessError, sameIds, validateAccess } from '../../utils/classes';
import AccessBadge from './AccessBadge';
import AccessPicker from './AccessPicker';
import './Classes.css';

/**
 * "Kim yecha oladi" kartasi (test tafsiloti, Sozlamalar tabi). Draft VA active testda tahrirlanadi: alohida "Saqlash" ->
 * `POST /tests/{id}/assign/`. Completed testda faqat o'qish. 'classes' -> 'code' o'tishda tasdiq so'raladi
 * (test kodni bilgan har kimga ochiladi). Active testda oqibatlari ogohlantiriladi.
 * `onSaved(test)` — yangilangan test; chaqiruvchi qayta yuklaydi.
 */
export default function AccessCard({ test, onSaved }) {
  const completed = test.status === 'completed';
  const active = test.status === 'active';
  const initialIds = (test.assigned_classes ?? []).map(String);
  const [access, setAccess] = useState(test.access === ACCESS_CLASSES ? ACCESS_CLASSES : ACCESS_CODE);
  const [classIds, setClassIds] = useState(initialIds);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmCode, setConfirmCode] = useState(false);

  const dirty = access !== (test.access === ACCESS_CLASSES ? ACCESS_CLASSES : ACCESS_CODE) || (access === ACCESS_CLASSES && !sameIds(classIds, initialIds));

  const save = async () => {
    const saved = await assignTest(test.id, assignPayload(access, classIds));
    toast.success(access === ACCESS_CLASSES ? 'Kirish sozlamasi saqlandi: test tanlangan sinflarga ochiq' : 'Kirish sozlamasi saqlandi: test kod bilan hammaga ochiq');
    onSaved?.(saved);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving || completed) return;
    const problem = validateAccess(access, classIds);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setBanner('');
    if (test.access === ACCESS_CLASSES && access === ACCESS_CODE) {
      setConfirmCode(true);
      return;
    }
    setSaving(true);
    try {
      await save();
    } catch (err) {
      const parsed = parseApiError(err);
      const field = pickAccessError(parsed.fieldErrors);
      if (field) setError(field);
      else setBanner(errorWithHint(err));
      if (parsed.code === 'test_completed') onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const confirmToCode = async () => {
    await save();
    setConfirmCode(false);
  };

  if (completed) {
    const names = assignedClassNames(test);
    return (
      <section className="card access-card" aria-labelledby="access-card-title">
        <h2 id="access-card-title">Kim yecha oladi</h2>
        <p className="form-note-box" role="note">
          <FiLock aria-hidden="true" />
          <span>Test yakunlangan: kirish sozlamalarini o&apos;zgartirib bo&apos;lmaydi.</span>
        </p>
        <p>
          <AccessBadge test={test} showNames={false} />
        </p>
        {names.length > 0 && (
          <ul className="access-card__names" aria-label="Tayinlangan sinflar">
            {names.map((n) => (
              <li key={n}>
                <span className="ui-badge ui-badge--neutral">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <section className="card access-card" aria-labelledby="access-card-title">
      <h2 id="access-card-title">Kim yecha oladi</h2>
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form onSubmit={submit} noValidate aria-labelledby="access-card-title">
        <AccessPicker
          idPrefix={`access-${test.id}`}
          access={access}
          classIds={classIds}
          onAccessChange={(v) => {
            setAccess(v);
            setError('');
          }}
          onClassIdsChange={(ids) => {
            setClassIds(ids);
            setError('');
          }}
          knownClasses={test.assigned_classes_info ?? []}
          error={error}
        />
        {active && (
          <p className="form-note-box access-card__warn" role="note">
            <FiAlertTriangle aria-hidden="true" />
            <span>
              Test faol. Yangi qo&apos;shilgan sinf o&apos;quvchilariga bildirishnoma boradi. Olib tashlangan sinf o&apos;quvchilari yangi urinish boshlay olmaydi,
              lekin ochiq (boshlangan) urinishlari davom etadi.
            </span>
          </p>
        )}
        <div className="access-card__actions">
          <Button type="submit" icon={<FiSave aria-hidden="true" />} loading={saving} disabled={!dirty}>
            Saqlash
          </Button>
          {dirty && !saving && <span className="cell-sub">Saqlanmagan o&apos;zgarishlar bor</span>}
        </div>
      </form>

      <ConfirmModal
        open={confirmCode}
        title="Testni hamma uchun ochish"
        confirmLabel="Ha, kod bilan ochiq qilish"
        onConfirm={confirmToCode}
        onCancel={() => setConfirmCode(false)}
        getErrorMessage={errorWithHint}
      >
        <p>
          Test <strong>kodni bilgan har kimga</strong> ochiladi (kod: {test.test_code}): sinflarga cheklov olib tashlanadi.
        </p>
        <p>Tanlangan sinflar bilan bog&apos;lanish uziladi (sinflar va o&apos;quvchilar o&apos;zgarmaydi).</p>
      </ConfirmModal>
    </section>
  );
}
