import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiLock, FiPlus } from 'react-icons/fi';
import { listSubjects } from '../../api/subjects';
import { createTest, updateTest } from '../../api/tests';
import AccessPicker from '../../components/classes/AccessPicker';
import GradePicker from '../../components/grades/GradePicker';
import { Button, Input, NumberInput, RadioGroup, Select, Switch, Textarea } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import { languageLevelOptions, languageOptions, parseLanguage } from '../../utils/languageLevels';
import { parseApiError } from '../../utils/extractApiError';
import { DIFFICULTY_LABELS, SHOW_RESULTS_DESCRIPTIONS, SHOW_RESULTS_LABELS } from '../../utils/labels';
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DURATION_MAX,
  DURATION_MIN,
  TEST_FIELD_MAP,
  TITLE_MAX,
  formToPayload,
  lockedFields,
  testToForm,
  validateTestForm,
} from '../../utils/testForm';
import NewSubjectModal from './NewSubjectModal';

const DIFFICULTY_OPTIONS = Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }));
const SHOW_RESULTS_OPTIONS = Object.entries(SHOW_RESULTS_LABELS).map(([value, text]) => ({
  value,
  label: text,
  description: SHOW_RESULTS_DESCRIPTIONS[value],
}));
const LANGUAGE_OPTIONS = languageOptions("Yo'q (til testi emas)");
const LEVEL_OPTIONS = languageLevelOptions('Darajani tanlang…');
const ATTEMPT_OPTIONS = [
  { value: '1', label: '1 marta' },
  { value: '2', label: '2 marta' },
  { value: '3', label: '3 marta' },
  { value: 'unlimited', label: 'Cheksiz' },
  { value: 'custom', label: 'Boshqa son' },
];

const LOCK_REASON = {
  active: "Test faol: bu sozlamani o'zgartirib bo'lmaydi (o'quvchilar yechayotgan bo'lishi mumkin).",
  completed: "Yakunlangan testni tahrirlab bo'lmaydi.",
};

/**
 * Test yaratish va tahrirlash formasi (bitta komponent).
 * `test` berilsa — tahrirlash (holatga qarab maydonlar qulflanadi), aks holda yaratish.
 * `onSaved(test)` — muvaffaqiyatdan keyin chaqiriladi (yaratishda chaqiruvchi tafsilotga o'tadi).
 */
export default function TestForm({ test, onSaved, cancelTo = '/teacher/tests' }) {
  const isEdit = Boolean(test);
  const status = test?.status ?? 'draft';
  const locked = useMemo(() => lockedFields(status), [status]);
  const lockedBy = (field) => locked.has(field);
  const completed = status === 'completed';
  const lockHint = LOCK_REASON[status];

  const [values, setValues] = useState(() => testToForm(test));
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [subjectModal, setSubjectModal] = useState(false);
  const [createdSubjects, setCreatedSubjects] = useState([]);
  const [focusNonce, setFocusNonce] = useState(0);
  const formRef = useRef(null);
  const addSubjectRef = useRef(null);

  const subjectsState = useAsync((signal) => listSubjects({ page_size: 200, ordering: 'name' }, { signal }), 'teacher-test-form-subjects');

  const subjectOptions = useMemo(() => {
    const byId = new Map();
    (subjectsState.data?.results ?? []).forEach((s) => byId.set(String(s.id), s.name));
    createdSubjects.forEach((s) => byId.set(String(s.id), s.name));
    // Tahrirlanayotgan testning fani ro'yxatda bo'lmasa (masalan 200 tadan keyin) ham ko'rinib tursin.
    if (test && test.subject != null && !byId.has(String(test.subject))) byId.set(String(test.subject), test.subject_name || `Fan #${test.subject}`);
    const list = [...byId.entries()].map(([value, name]) => ({ value, label: name })).sort((a, b) => a.label.localeCompare(b.label, 'uz'));
    const placeholder = subjectsState.loading && !subjectsState.data ? 'Fanlar yuklanmoqda…' : 'Fanni tanlang…';
    return [{ value: '', label: placeholder }, ...list];
  }, [subjectsState.data, subjectsState.loading, createdSubjects, test]);

  // Xatodan keyin fokus birinchi noto'g'ri maydonga.
  useEffect(() => {
    if (focusNonce) formRef.current?.querySelector('[aria-invalid="true"], .class-picker.is-error input')?.focus();
  }, [focusNonce]);

  const set = (name) => (value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  };
  const setInput = (name) => (e) => set(name)(e.target.value);

  const showErrors = (next, bannerText = '') => {
    setErrors(next);
    setBanner(bannerText);
    setFocusNonce((n) => n + 1);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving || completed) return;
    const clientErrors = validateTestForm(values);
    if (Object.keys(clientErrors).length) {
      showErrors(clientErrors);
      return;
    }
    setSaving(true);
    setBanner('');
    setErrors({});
    try {
      const payload = formToPayload(values, { includeAccess: !isEdit });
      const saved = isEdit ? await updateTest(test.id, payload) : await createTest(payload);
      toast.success(isEdit ? 'Test sozlamalari saqlandi' : `"${saved.title}" testi yaratildi`);
      onSaved?.(saved);
    } catch (err) {
      const parsed = parseApiError(err);
      const mapped = {};
      const unknown = [];
      Object.entries(parsed.fieldErrors).forEach(([key, msg]) => {
        let target = TEST_FIELD_MAP[key];
        if (key === 'max_attempts' && values.attemptsMode !== 'custom') target = 'attemptsMode';
        if (target) mapped[target] = msg;
        else unknown.push(msg);
      });
      const bannerText = unknown.length || Object.keys(mapped).length === 0 ? parsed.message : '';
      showErrors(mapped, bannerText);
    } finally {
      setSaving(false);
    }
  };

  const onSubjectCreated = (subject) => {
    setCreatedSubjects((list) => [...list, subject]);
    set('subject')(String(subject.id));
    setSubjectModal(false);
    toast.success(`"${subject.name}" fani qo'shildi`);
    // Modal yopilganda fokus tugmaga qaytadi (Modal o'zi); tanlangan fan Select'da ko'rinadi.
  };

  const durationHint = lockedBy('duration') ? lockHint : `${DURATION_MIN} dan ${DURATION_MAX} daqiqagacha`;

  return (
    <>
      <form ref={formRef} className="test-form" onSubmit={submit} noValidate aria-label={isEdit ? 'Test sozlamalari' : 'Yangi test'}>
        {isEdit && status !== 'draft' && (
          <p className="form-note-box" role="note">
            <FiLock aria-hidden="true" />
            <span>
              {completed
                ? "Test yakunlangan: sozlamalarni o'zgartirib bo'lmaydi."
                : "Test faol: faqat nom, tavsif, sinf darajalari, til/daraja va natijani ko'rsatish usulini o'zgartirish mumkin. Qolgan sozlamalar qulflangan."}
            </span>
          </p>
        )}
        {banner && (
          <p className="form-banner" role="alert">
            {banner}
          </p>
        )}

        <section className="card test-form__section" aria-labelledby="tf-main">
          <h2 id="tf-main">Asosiy ma&apos;lumotlar</h2>
          <div className="form-grid">
            <Input
              className="span-2"
              label="Test nomi"
              required
              value={values.title}
              onChange={setInput('title')}
              error={errors.title}
              maxLength={TITLE_MAX}
              disabled={lockedBy('title')}
              autoComplete="off"
            />
            <Textarea
              className="span-2"
              label="Tavsif"
              value={values.description}
              onChange={setInput('description')}
              error={errors.description}
              disabled={lockedBy('description')}
              hint="Ixtiyoriy: test haqida qisqa izoh."
            />
            <div className="subject-row">
              <Select
                label="Fan"
                required
                value={values.subject}
                onChange={set('subject')}
                options={subjectOptions}
                error={errors.subject}
                disabled={lockedBy('subject')}
                hint={lockedBy('subject') ? lockHint : undefined}
              />
              {!lockedBy('subject') && (
                <Button ref={addSubjectRef} variant="secondary" icon={<FiPlus aria-hidden="true" />} onClick={() => setSubjectModal(true)}>
                  Yangi fan qo&apos;shish
                </Button>
              )}
              {subjectsState.error && !lockedBy('subject') && (
                <p className="field__error subject-row__error" role="alert">
                  Fanlar ro&apos;yxatini yuklab bo&apos;lmadi: {subjectsState.error.message}{' '}
                  <button type="button" className="link-btn" onClick={subjectsState.reload}>
                    Qayta urinish
                  </button>
                </p>
              )}
            </div>
            <Select
              label="Qiyinlik"
              value={values.difficulty}
              onChange={set('difficulty')}
              options={DIFFICULTY_OPTIONS}
              error={errors.difficulty}
              disabled={lockedBy('difficulty')}
              hint={lockedBy('difficulty') ? lockHint : undefined}
            />
          </div>
        </section>

        {!isEdit && (
          <section className="card test-form__section" aria-labelledby="tf-access">
            <h2 id="tf-access">Kimlar yecha oladi</h2>
            <AccessPicker
              idPrefix="tf-access"
              access={values.access}
              classIds={values.classIds}
              onAccessChange={set('access')}
              onClassIdsChange={set('classIds')}
              error={errors.classIds}
            />
          </section>
        )}

        <section className="card test-form__section" aria-labelledby="tf-grades">
          <h2 id="tf-grades">Sinf darajalari</h2>
          <GradePicker
            idPrefix="tf-grades"
            legend="Qaysi sinf darajalari uchun"
            value={values.gradeLevels}
            onChange={set('gradeLevels')}
            disabled={lockedBy('gradeLevels')}
            error={errors.gradeLevels}
            hint={lockedBy('gradeLevels') ? lockHint : "Tanlanmasa, daraja bo'yicha cheklanmaydi. Tanlansa, test faqat shu darajadagi o'quvchilarga ko'rinadi (darajasi tanlanmagan o'quvchilarga ko'rinmaydi)."}
          />
          {status === 'active' && (
            <p className="form-note-box" role="note">
              <FiAlertTriangle aria-hidden="true" />
              <span>Test faol: daraja o&apos;zgarsa, yangi urinish boshlay olmaydigan o&apos;quvchilar bo&apos;lishi mumkin. Boshlagan o&apos;quvchilar davom etadi.</span>
            </p>
          )}
        </section>

        <section className="card test-form__section" aria-labelledby="tf-language">
          <h2 id="tf-language">Til va daraja</h2>
          <div className="form-grid">
            <Select
              label="Til"
              value={values.language}
              onChange={(v) => {
                set('language')(v);
                if (!v) set('languageLevel')('');
              }}
              options={LANGUAGE_OPTIONS}
              error={errors.language}
              disabled={lockedBy('language')}
              hint={lockedBy('language') ? lockHint : "Ixtiyoriy. Til testlari uchun (Ingliz yoki Rus tili)."}
            />
            {parseLanguage(values.language) && (
              <Select
                label="Daraja"
                required
                value={values.languageLevel}
                onChange={set('languageLevel')}
                options={LEVEL_OPTIONS}
                error={errors.languageLevel}
                disabled={lockedBy('languageLevel')}
                hint={lockedBy('languageLevel') ? lockHint : "Test faqat shu tildagi darajasi aynan shunga teng o'quvchilarga ko'rinadi."}
              />
            )}
          </div>
          {status === 'active' && (
            <p className="form-note-box" role="note">
              <FiAlertTriangle aria-hidden="true" />
              <span>Test faol: til yoki daraja o&apos;zgarsa, mos kelmagan o&apos;quvchilarga test ko&apos;rinmay qoladi (urinishi ochiq bo&apos;lganlar davom etadi).</span>
            </p>
          )}
        </section>

        <section className="card test-form__section" aria-labelledby="tf-time">
          <h2 id="tf-time">Vaqt va urinishlar</h2>
          <div className="form-grid">
            <NumberInput
              className="span-2"
              label="Davomiyligi (daqiqa)"
              required
              value={values.duration}
              onChange={set('duration')}
              error={errors.duration}
              maxDigits={3}
              disabled={lockedBy('duration')}
              hint={durationHint}
            />
            <RadioGroup
              className="span-2"
              legend="Urinishlar soni"
              layout="inline"
              value={values.attemptsMode}
              onChange={set('attemptsMode')}
              options={ATTEMPT_OPTIONS}
              disabled={lockedBy('attemptsMode')}
              error={errors.attemptsMode}
              hint={
                lockedBy('attemptsMode')
                  ? lockHint
                  : "O'quvchi bu testni necha marta topshira olishi. \"Cheksiz\" — istalgancha (serverda 0 sifatida saqlanadi)."
              }
            />
            {values.attemptsMode === 'custom' && (
              <NumberInput
                className="span-2"
                label="Urinishlar soni (maxsus)"
                required
                value={values.attemptsCustom}
                onChange={set('attemptsCustom')}
                error={errors.attemptsCustom}
                maxDigits={3}
                disabled={lockedBy('attemptsCustom')}
                hint={`${ATTEMPTS_MIN} dan ${ATTEMPTS_MAX} gacha`}
              />
            )}
          </div>
        </section>

        <section className="card test-form__section" aria-labelledby="tf-results">
          <h2 id="tf-results">Natijalarni ko&apos;rsatish</h2>
          <RadioGroup
            legend="O'quvchi test tugagach nimani ko'radi"
            value={values.showResults}
            onChange={set('showResults')}
            options={SHOW_RESULTS_OPTIONS}
            disabled={lockedBy('showResults')}
            error={errors.showResults}
          />
          <p className="form-note__hint test-form__reveal">
            Eslatma: to&apos;g&apos;ri javoblar o&apos;quvchiga darhol ochilmaydi. Ular faqat o&apos;quvchi barcha urinishlarini tugatgach
            (urinishlar soni cheklangan bo&apos;lsa) yoki test yakunlangach ko&apos;rinadi; shunga qadar faqat ball ko&apos;rsatiladi.
          </p>
        </section>

        <section className="card test-form__section" aria-labelledby="tf-shuffle">
          <h2 id="tf-shuffle">Aralashtirish</h2>
          <div className="test-form__switches">
            <Switch
              label="Savollar tartibini aralashtirish"
              hint={lockedBy('shuffleQuestions') ? lockHint : "Har bir o'quvchiga savollar turli tartibda chiqadi (bir-biridan ko'chirib bo'lmaydi)."}
              checked={values.shuffleQuestions}
              onChange={set('shuffleQuestions')}
              disabled={lockedBy('shuffleQuestions')}
            />
            <Switch
              label="Variantlar tartibini aralashtirish"
              hint={lockedBy('shuffleChoices') ? lockHint : "Har bir savolda javob variantlari har o'quvchiga turlicha tartibda chiqadi (bir-biridan ko'chirib bo'lmaydi)."}
              checked={values.shuffleChoices}
              onChange={set('shuffleChoices')}
              disabled={lockedBy('shuffleChoices')}
            />
          </div>
        </section>

        <section className="card test-form__section" aria-labelledby="tf-fullscreen">
          <h2 id="tf-fullscreen">To&apos;liq ekran rejimi</h2>
          <div className="test-form__switches">
            <Switch
              label="To'liq ekranda yechish talab qilinadi"
              hint={
                lockedBy('requireFullscreen')
                  ? lockHint
                  : "O'quvchi test davomida to'liq ekrandan chiqsa, bu tab almashtirish kabi qayd etiladi va u davom etish uchun qaytishi kerak. Ba'zi qurilmalarda (masalan iPhone) brauzer to'liq ekranni qo'llab-quvvatlamaydi — u yerda talab qo'llanmaydi."
              }
              checked={values.requireFullscreen}
              onChange={set('requireFullscreen')}
              disabled={lockedBy('requireFullscreen')}
            />
          </div>
        </section>

        <div className="test-form__actions">
          {!isEdit && (
            <Link to={cancelTo} className="btn btn--secondary btn--md">
              <span className="btn__label">Bekor qilish</span>
            </Link>
          )}
          {!completed && (
            <Button type="submit" loading={saving}>
              {isEdit ? 'Saqlash' : 'Testni yaratish'}
            </Button>
          )}
        </div>
      </form>

      {subjectModal && <NewSubjectModal onClose={() => setSubjectModal(false)} onCreated={onSubjectCreated} />}
    </>
  );
}
