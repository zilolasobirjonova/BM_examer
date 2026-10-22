import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiGlobe, FiSave, FiX } from 'react-icons/fi';
import { updateProfile } from '../../api/auth';
import { Button } from '../common';
import useAuth from '../../hooks/useAuth';
import { parseApiError } from '../../utils/extractApiError';
import { parseLanguageLevel } from '../../utils/languageLevels';
import LanguageLevelFields from './LanguageLevelFields';
import '../grades/Grades.css';

const KEY_PREFIX = 'bm:language-notice-dismissed:';

function readDismissed(userId) {
  try {
    return window.localStorage.getItem(`${KEY_PREFIX}${userId}`) === '1';
  } catch {
    return false; // storage yopiq/xato: banner yopilgunicha ko'rinadi
  }
}
function writeDismissed(userId) {
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${userId}`, '1');
  } catch {
    /* storage ishlamasa: faqat joriy ko'rishda yashiriladi */
  }
}

/**
 * Til darajasi yo'q o'quvchiga yumshoq banner + TO'G'RIDAN-TO'G'RI tez tanlash (Profilga o'tmasdan).
 * Ikkala daraja ham bo'sh bo'lsa ko'rinadi; saqlangach (`setUser`) o'zi yo'qoladi va `onSaved` ro'yxatni yangilaydi.
 * Yopish `localStorage` da foydalanuvchi bo'yicha eslab qolinadi (xatoga chidamli).
 */
export default function LanguageNotice({ onSaved }) {
  const { user, setUser } = useAuth();
  const [closed, setClosed] = useState(() => (user?.id != null ? readDismissed(user.id) : false));
  const [values, setValues] = useState({ english_level: '', russian_level: '' });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');

  if (!user || user.role !== 'student' || closed) return null;
  if (parseLanguageLevel(user.english_level) || parseLanguageLevel(user.russian_level)) return null;

  const dirty = Boolean(values.english_level || values.russian_level);
  const submit = async (e) => {
    e.preventDefault();
    if (saving || !dirty) return;
    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      const updated = await updateProfile({ english_level: values.english_level, russian_level: values.russian_level });
      setUser(updated);
      toast.success('Til darajasi saqlandi');
      onSaved?.(updated);
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      if (Object.keys(parsed.fieldErrors).length === 0) setMessage(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="grade-banner language-banner" aria-label="Til darajasi">
      <FiGlobe className="grade-banner__icon" aria-hidden="true" />
      <form className="language-banner__form" onSubmit={submit} noValidate>
        <p className="grade-banner__text">
          <strong>Til olimpiadalari uchun Ingliz tili / Rus tili darajangizni tanlang</strong> — faqat sizning darajangizdagi til testlari ko&apos;rinadi.
        </p>
        <div className="language-banner__fields">
          <LanguageLevelFields
            idPrefix="notice"
            values={values}
            errors={errors}
            disabled={saving}
            onChange={(name, v) => {
              setValues((prev) => ({ ...prev, [name]: v }));
              setErrors((prev) => ({ ...prev, [name]: undefined }));
            }}
          />
          <Button type="submit" size="sm" icon={<FiSave aria-hidden="true" />} loading={saving} disabled={!dirty}>
            Saqlash
          </Button>
        </div>
        {message && (
          <p className="field__error" role="alert">
            {message}
          </p>
        )}
      </form>
      <Button
        variant="ghost"
        size="sm"
        icon={<FiX aria-hidden="true" />}
        aria-label="Til darajasi eslatmasini yopish"
        onClick={() => {
          writeDismissed(user.id);
          setClosed(true);
        }}
      />
    </section>
  );
}
