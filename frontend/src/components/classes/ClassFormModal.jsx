import { useState } from 'react';
import { createClass, updateClass } from '../../api/classes';
import { Button, Input, Modal, Textarea } from '../common';
import { useT } from '../../i18n';
import { parseApiError } from '../../utils/extractApiError';
import { CLASS_DESCRIPTION_MAX, CLASS_NAME_MAX } from '../../utils/classes';

const FIELDS = ['name', 'description'];

/**
 * Sinf yaratish / tahrirlash oynasi (nom + tavsif). Tahrirlashda faqat o'zgargan maydonlar PATCH qilinadi.
 * Backend xatolari: takror nom (`already_taken`) — "Nom" maydoni ostida; boshqalari — banner.
 * `onSaved(saved, wasEdit)` — muvaffaqiyatdan keyin (oynani yopish chaqiruvchida).
 */
export default function ClassFormModal({ schoolClass, onClose, onSaved }) {
  const t = useT();
  const isEdit = Boolean(schoolClass);
  const [values, setValues] = useState({ name: schoolClass?.name ?? '', description: schoolClass?.description ?? '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');

  const set = (name) => (e) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    setErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const name = values.name.trim();
    const description = values.description.trim();
    if (!name) {
      setErrors({ name: t('classes.form.nameRequired') });
      return;
    }
    setSaving(true);
    setErrors({});
    setBanner('');
    try {
      let saved;
      if (isEdit) {
        const patch = {};
        if (name !== schoolClass.name) patch.name = name;
        if (description !== (schoolClass.description ?? '')) patch.description = description;
        saved = Object.keys(patch).length ? await updateClass(schoolClass.id, patch) : schoolClass;
      } else {
        saved = await createClass({ name, description });
      }
      onSaved(saved, isEdit);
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
      title={isEdit ? t('classes.form.titleEdit') : t('classes.form.titleNew')}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="class-form" loading={saving}>
            {isEdit ? t('common.save') : t('classes.form.create')}
          </Button>
        </>
      }
    >
      {banner && (
        <p className="form-banner" role="alert">
          {banner}
        </p>
      )}
      <form id="class-form" className="form-grid" onSubmit={submit} noValidate>
        <Input
          className="span-2"
          label={t('classes.form.nameLabel')}
          required
          value={values.name}
          onChange={set('name')}
          error={errors.name}
          maxLength={CLASS_NAME_MAX}
          hint={t('classes.form.nameHint')}
          autoComplete="off"
          data-autofocus
        />
        <Textarea
          className="span-2"
          label={t('classes.form.descLabel')}
          value={values.description}
          onChange={set('description')}
          error={errors.description}
          maxLength={CLASS_DESCRIPTION_MAX}
          hint={t('classes.form.descHint')}
        />
      </form>
    </Modal>
  );
}
