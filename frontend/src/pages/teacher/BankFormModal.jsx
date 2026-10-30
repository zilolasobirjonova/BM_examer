import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiPlus } from 'react-icons/fi';
import { createBank, updateBank } from '../../api/banks';
import { listSubjects } from '../../api/subjects';
import { Button, Input, Modal, Select } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import { useT } from '../../i18n';
import { parseApiError } from '../../utils/extractApiError';
import NewSubjectModal from './NewSubjectModal';

const FIELDS = ['name', 'subject'];

/**
 * Savol bankini yaratish/tahrirlash (nom + fan). Yangi fan 5a dagi `NewSubjectModal` orqali qo'shiladi (ichma-ich modal:
 * Modal steki Esc/Tab ni eng yuqorisiga beradi). Tahrirlashda faqat o'zgargan maydonlar PATCH qilinadi.
 */
export default function BankFormModal({ bank, onClose, onSaved }) {
  const t = useT();
  const isEdit = Boolean(bank);
  const [name, setName] = useState(bank?.name ?? '');
  const [subject, setSubject] = useState(bank ? String(bank.subject) : '');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const { user } = useAuth(); // fanni faqat admin qo'shadi
  const [subjectModal, setSubjectModal] = useState(false);
  const [createdSubjects, setCreatedSubjects] = useState([]);
  const addSubjectRef = useRef(null);

  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'bank-form-subjects');
  const subjectOptions = useMemo(() => {
    const byId = new Map();
    (subjectsState.data?.results ?? []).forEach((s) => byId.set(String(s.id), s.name));
    createdSubjects.forEach((s) => byId.set(String(s.id), s.name));
    if (bank && !byId.has(String(bank.subject))) byId.set(String(bank.subject), bank.subject_name || t('teacher.form.subjectFallback', { id: bank.subject }));
    const placeholder = subjectsState.loading && !subjectsState.data ? t('teacher.form.subjectsLoading') : t('teacher.form.subjectPlaceholder');
    return [{ value: '', label: placeholder }, ...[...byId].map(([value, text]) => ({ value, label: text }))];
  }, [subjectsState.data, subjectsState.loading, createdSubjects, bank, t]);

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    const next = {};
    if (!trimmed) next.name = t('teacher.bankForm.nameRequired');
    if (!subject) next.subject = t('teacher.form.errors.subject');
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    try {
      let saved;
      if (isEdit) {
        const patch = {};
        if (trimmed !== bank.name) patch.name = trimmed;
        if (Number(subject) !== bank.subject) patch.subject = Number(subject);
        saved = Object.keys(patch).length ? await updateBank(bank.id, patch) : bank;
      } else {
        saved = await createBank({ name: trimmed, subject: Number(subject) });
      }
      onSaved(saved);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      const unknown = Object.keys(parsed.fieldErrors).some((k) => !FIELDS.includes(k));
      if (Object.keys(parsed.fieldErrors).length === 0 || unknown) setBanner(parsed.message);
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose();
  };

  const onSubjectCreated = (created) => {
    setCreatedSubjects((list) => [...list, created]);
    setSubject(String(created.id));
    setSubjectModal(false);
    toast.success(t('teacher.form.subjectAdded', { name: created.name }));
    setTimeout(() => addSubjectRef.current?.focus(), 0);
  };

  return (
    <>
      <Modal
        open
        onClose={close}
        title={isEdit ? t('teacher.bankForm.titleEdit') : t('teacher.bankForm.titleNew')}
        closeOnBackdrop={false}
        closeOnEsc={!subjectModal}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="bank-form" loading={saving}>
              {isEdit ? t('common.save') : t('teacher.bankForm.create')}
            </Button>
          </>
        }
      >
        {banner && (
          <p className="form-banner" role="alert">
            {banner}
          </p>
        )}
        <form id="bank-form" className="form-grid" onSubmit={submit} noValidate>
          <Input className="span-2" label={t('teacher.common.name')} required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={200} autoComplete="off" />
          <div className="span-2 subject-row">
            <Select label={t('teacher.common.subject')} required value={subject} onChange={setSubject} options={subjectOptions} error={errors.subject} />
            {user?.role === 'admin' && (
              <Button ref={addSubjectRef} variant="secondary" icon={<FiPlus aria-hidden="true" />} onClick={() => setSubjectModal(true)}>
                {t('teacher.bankForm.newSubject')}
              </Button>
            )}
            {subjectsState.error && (
              <p className="field__error subject-row__error" role="alert">
                {t('teacher.form.subjectsFailed', { error: subjectsState.error.message })}{' '}
                <button type="button" className="link-btn" onClick={subjectsState.reload}>
                  {t('common.retry')}
                </button>
              </p>
            )}
          </div>
        </form>
      </Modal>
      {subjectModal && <NewSubjectModal onClose={() => setSubjectModal(false)} onCreated={onSubjectCreated} />}
    </>
  );
}
