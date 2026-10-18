import { useState } from 'react';
import { createSubject } from '../../api/subjects';
import { Button, Input, Modal, Textarea } from '../../components/common';
import { parseApiError } from '../../utils/extractApiError';

const FIELDS = ['name', 'description', 'icon'];

/**
 * Teacher uchun "Yangi fan qo'shish" (POST /subjects/ — admin va teacher). Tahrirlash/o'chirish faqat admin uchun, shuning
 * uchun bu yerda faqat yaratish. Nom takrori (katta-kichik harfsiz) backend 400 `name` xatosi sifatida maydon ostida chiqadi.
 */
export default function NewSubjectModal({ onClose, onCreated }) {
  const [values, setValues] = useState({ name: '', description: '', icon: '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const name = values.name.trim();
    if (!name) {
      setErrors({ name: 'Fan nomi majburiy.' });
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    try {
      const subject = await createSubject({ name, description: values.description.trim(), icon: values.icon.trim() });
      onCreated(subject);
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

  return (
    <Modal
      open
      onClose={close}
      title="Yangi fan qo'shish"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Bekor qilish
          </Button>
          <Button type="submit" form="new-subject-form" loading={saving}>
            Qo&apos;shish
          </Button>
        </>
      }
    >
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form id="new-subject-form" className="form-grid" onSubmit={submit} noValidate>
        <Input className="span-2" label="Nomi" required value={values.name} onChange={set('name')} error={errors.name} maxLength={100} autoComplete="off" />
        <Textarea className="span-2" label="Tavsif" value={values.description} onChange={set('description')} error={errors.description} />
        <Input
          className="span-2"
          label="Belgi (icon)"
          value={values.icon}
          onChange={set('icon')}
          error={errors.icon}
          maxLength={50}
          hint="Ixtiyoriy: emoji yoki qisqa nom, masalan 📐"
          autoComplete="off"
        />
      </form>
    </Modal>
  );
}
