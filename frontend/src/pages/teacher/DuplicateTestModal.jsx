import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { duplicateTest } from '../../api/tests';
import { Button, Input, Modal } from '../../components/common';
import { useT } from '../../i18n';
import { parseApiError } from '../../utils/extractApiError';

const DUPLICATE_TITLE_MAX = 200;
const defaultCopyTitle = (title, suffix) => `${title} ${suffix}`.slice(0, DUPLICATE_TITLE_MAX);

/**
 * Test nusxasini yaratish (faqat teacher). Backend: yangi DRAFT test, yangi kod, access='code', sinflar tayinlanmaydi.
 * Muvaffaqiyatda yangi test sahifasiga o'tadi. Xatolar (429 throttle, 404, 400 title) modal ichida ko'rsatiladi.
 */
export default function DuplicateTestModal({ test, onClose }) {
  const t = useT();
  const navigate = useNavigate();
  const [title, setTitle] = useState(() => defaultCopyTitle(test.title, t('teacher.duplicate.copySuffix')));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setFieldError(t('teacher.duplicate.nameRequired'));
      return;
    }
    setSaving(true);
    setError('');
    setFieldError('');
    try {
      const copy = await duplicateTest(test.id, { title: trimmed });
      toast.success(t('teacher.duplicate.created'), { duration: 6000 });
      onClose();
      navigate(`/teacher/tests/${copy.id}`);
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.fieldErrors.title) setFieldError(parsed.fieldErrors.title);
      else setError(parsed.hint ? `${parsed.message} ${parsed.hint}` : parsed.message);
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
      title={t('teacher.duplicate.title')}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="duplicate-test-form" loading={saving}>
            {t('teacher.detail.duplicate')}
          </Button>
        </>
      }
    >
      {error && (
        <p className="form-banner" role="alert">
          {error}
        </p>
      )}
      <form id="duplicate-test-form" onSubmit={submit} noValidate>
        <Input
          label={t('teacher.duplicate.name')}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={fieldError}
          maxLength={DUPLICATE_TITLE_MAX}
          autoComplete="off"
          hint={t('teacher.duplicate.hint')}
        />
      </form>
    </Modal>
  );
}
