import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiLock, FiPlus, FiUpload } from 'react-icons/fi';
import { listSubjects } from '../../api/subjects';
import { createTest, updateTest } from '../../api/tests';
import AccessPicker from '../../components/classes/AccessPicker';
import GradePicker from '../../components/grades/GradePicker';
import { Button, Input, NumberInput, RadioGroup, Select, Switch, Textarea } from '../../components/common';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import { useI18n } from '../../i18n';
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
  attemptsValue,
  formToPayload,
  lockedFields,
  testToForm,
  validateTestForm,
} from '../../utils/testForm';
import NewSubjectModal from './NewSubjectModal';

/**
 * Test yaratish va tahrirlash formasi (bitta komponent).
 * `test` berilsa — tahrirlash (holatga qarab maydonlar qulflanadi), aks holda yaratish.
 * `onSaved(test)` — muvaffaqiyatdan keyin chaqiriladi (yaratishda chaqiruvchi tafsilotga o'tadi).
 */
export default function TestForm({ test, onSaved, cancelTo = '/teacher/tests' }) {
  const { t, lang } = useI18n();
  const DIFFICULTY_OPTIONS = Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }));
  const SHOW_RESULTS_OPTIONS = Object.entries(SHOW_RESULTS_LABELS).map(([value, text]) => ({
    value,
    label: text,
    description: SHOW_RESULTS_DESCRIPTIONS[value],
  }));
  const LANGUAGE_OPTIONS = languageOptions(t('teacher.form.languageNone'));
  const LEVEL_OPTIONS = languageLevelOptions(t('teacher.form.levelPlaceholder'));
  const ATTEMPT_OPTIONS = [
    { value: '1', label: t('teacher.form.attemptTimes', { count: 1 }) },
    { value: '2', label: t('teacher.form.attemptTimes', { count: 2 }) },
    { value: '3', label: t('teacher.form.attemptTimes', { count: 3 }) },
    { value: 'unlimited', label: t('teacher.common.unlimited') },
    { value: 'custom', label: t('teacher.form.attemptCustom') },
  ];
  const LOCK_REASON = {
    active: t('teacher.form.lockActive'),
    completed: t('teacher.form.lockCompleted'),
  };
  const isEdit = Boolean(test);
  const status = test?.status ?? 'draft';
  const locked = useMemo(() => lockedFields(status), [status]);
  const lockedBy = (field) => locked.has(field);
  const completed = status === 'completed';
  const lockHint = LOCK_REASON[status];

  const [values, setValues] = useState(() => testToForm(test));
  // FR-TEST-6: bir nechta urinish + javoblar ko'rinadigan rejim -> o'quvchi keyingi urinishda foydalanishi mumkin.
  const attempts = attemptsValue(values);
  const showMultiWarning = attempts !== 1 && attempts !== null && values.showResults !== 'score_only';
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const { user } = useAuth(); // fanni faqat admin qo'shadi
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
    if (test && test.subject != null && !byId.has(String(test.subject))) byId.set(String(test.subject), test.subject_name || t('teacher.form.subjectFallback', { id: test.subject }));
    const list = [...byId.entries()].map(([value, name]) => ({ value, label: name })).sort((a, b) => a.label.localeCompare(b.label, lang));
    const placeholder = subjectsState.loading && !subjectsState.data ? t('teacher.form.subjectsLoading') : t('teacher.form.subjectPlaceholder');
    return [{ value: '', label: placeholder }, ...list];
  }, [subjectsState.data, subjectsState.loading, createdSubjects, test, t, lang]);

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

  const submit = (e) => {
    e.preventDefault();
    return save(false);
  };

  // importAfter: test yaratilgach savollarni fayldan yuklash oynasi ochilsin (faqat yangi test).
  const save = async (importAfter) => {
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
      toast.success(isEdit ? t('teacher.form.savedSettings') : t('teacher.form.created', { title: saved.title }));
      onSaved?.(saved, { importQuestions: !isEdit && importAfter });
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
    toast.success(t('teacher.form.subjectAdded', { name: subject.name }));
    // Modal yopilganda fokus tugmaga qaytadi (Modal o'zi); tanlangan fan Select'da ko'rinadi.
  };

  const durationHint = lockedBy('duration') ? lockHint : t('teacher.form.durationHint', { min: DURATION_MIN, max: DURATION_MAX });

  return (
    <>
      <form ref={formRef} className="test-form" onSubmit={submit} noValidate aria-label={isEdit ? t('teacher.form.ariaSettings') : t('teacher.common.newTest')}>
        {isEdit && status !== 'draft' && (
          <p className="form-note-box" role="note">
            <FiLock aria-hidden="true" />
            <span>
              {completed ? t('teacher.form.noteCompleted') : t('teacher.form.noteActive')}
            </span>
          </p>
        )}
        {banner && (
          <p className="form-banner" role="alert">
            {banner}
          </p>
        )}

        <section className="card test-form__section" aria-labelledby="tf-main">
          <h2 id="tf-main">{t('teacher.form.main')}</h2>
          <div className="form-grid">
            <Input
              className="span-2"
              label={t('teacher.form.title')}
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
              label={t('teacher.form.description')}
              value={values.description}
              onChange={setInput('description')}
              error={errors.description}
              disabled={lockedBy('description')}
              hint={t('teacher.form.descriptionHint')}
            />
            <div className="subject-row">
              <Select
                label={t('teacher.common.subject')}
                required
                value={values.subject}
                onChange={set('subject')}
                options={subjectOptions}
                error={errors.subject}
                disabled={lockedBy('subject')}
                hint={lockedBy('subject') ? lockHint : undefined}
              />
              {!lockedBy('subject') && user?.role === 'admin' && (
                <Button ref={addSubjectRef} variant="secondary" icon={<FiPlus aria-hidden="true" />} onClick={() => setSubjectModal(true)}>
                  {t('teacher.form.addSubject')}
                </Button>
              )}
              {subjectsState.error && !lockedBy('subject') && (
                <p className="field__error subject-row__error" role="alert">
                  {t('teacher.form.subjectsFailed', { error: subjectsState.error.message })}{' '}
                  <button type="button" className="link-btn" onClick={subjectsState.reload}>
                    {t('common.retry')}
                  </button>
                </p>
              )}
            </div>
            <Select
              label={t('teacher.common.difficulty')}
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
            <h2 id="tf-access">{t('teacher.form.whoCan')}</h2>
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
          <h2 id="tf-grades">{t('teacher.form.grades')}</h2>
          <GradePicker
            idPrefix="tf-grades"
            legend={t('teacher.form.gradesLegend')}
            value={values.gradeLevels}
            onChange={set('gradeLevels')}
            disabled={lockedBy('gradeLevels')}
            error={errors.gradeLevels}
            hint={lockedBy('gradeLevels') ? lockHint : t('teacher.form.gradesHint')}
          />
          {status === 'active' && (
            <p className="form-note-box" role="note">
              <FiAlertTriangle aria-hidden="true" />
              <span>{t('teacher.form.gradesActiveNote')}</span>
            </p>
          )}
        </section>

        <section className="card test-form__section" aria-labelledby="tf-language">
          <h2 id="tf-language">{t('teacher.form.languageSection')}</h2>
          <div className="form-grid">
            <Select
              label={t('teacher.form.language')}
              value={values.language}
              onChange={(v) => {
                set('language')(v);
                if (!v) set('languageLevel')('');
              }}
              options={LANGUAGE_OPTIONS}
              error={errors.language}
              disabled={lockedBy('language')}
              hint={lockedBy('language') ? lockHint : t('teacher.form.languageHint')}
            />
            {parseLanguage(values.language) && (
              <Select
                label={t('teacher.form.level')}
                required
                value={values.languageLevel}
                onChange={set('languageLevel')}
                options={LEVEL_OPTIONS}
                error={errors.languageLevel}
                disabled={lockedBy('languageLevel')}
                hint={lockedBy('languageLevel') ? lockHint : t('teacher.form.levelHint')}
              />
            )}
          </div>
          {status === 'active' && (
            <p className="form-note-box" role="note">
              <FiAlertTriangle aria-hidden="true" />
              <span>{t('teacher.form.languageActiveNote')}</span>
            </p>
          )}
        </section>

        <section className="card test-form__section" aria-labelledby="tf-time">
          <h2 id="tf-time">{t('teacher.form.timeSection')}</h2>
          <div className="form-grid">
            <NumberInput
              className="span-2"
              label={t('teacher.form.duration')}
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
              legend={t('teacher.form.attempts')}
              layout="inline"
              value={values.attemptsMode}
              onChange={set('attemptsMode')}
              options={ATTEMPT_OPTIONS}
              disabled={lockedBy('attemptsMode')}
              error={errors.attemptsMode}
              hint={
                lockedBy('attemptsMode')
                  ? lockHint
                  : t('teacher.form.attemptsHint')
              }
            />
            {values.attemptsMode === 'custom' && (
              <NumberInput
                className="span-2"
                label={t('teacher.form.attemptsCustom')}
                required
                value={values.attemptsCustom}
                onChange={set('attemptsCustom')}
                error={errors.attemptsCustom}
                maxDigits={3}
                disabled={lockedBy('attemptsCustom')}
                hint={t('teacher.form.attemptsRange', { min: ATTEMPTS_MIN, max: ATTEMPTS_MAX })}
              />
            )}
          </div>
        </section>

        <section className="card test-form__section" aria-labelledby="tf-results">
          <h2 id="tf-results">{t('teacher.form.resultsSection')}</h2>
          <RadioGroup
            legend={t('teacher.form.resultsLegend')}
            value={values.showResults}
            onChange={set('showResults')}
            options={SHOW_RESULTS_OPTIONS}
            disabled={lockedBy('showResults')}
            error={errors.showResults}
          />
          <p className="form-note__hint test-form__reveal">
            {t('teacher.form.resultsNote')}
          </p>
          {showMultiWarning && (
            <p className="form-note__hint test-form__reveal" data-testid="results-multi-warning">
              {t('teacher.form.resultsMultiWarning')}
            </p>
          )}
        </section>

        <section className="card test-form__section" aria-labelledby="tf-shuffle">
          <h2 id="tf-shuffle">{t('teacher.form.shuffleSection')}</h2>
          <div className="test-form__switches">
            <Switch
              label={t('teacher.form.shuffleQuestions')}
              hint={lockedBy('shuffleQuestions') ? lockHint : t('teacher.form.shuffleQuestionsHint')}
              checked={values.shuffleQuestions}
              onChange={set('shuffleQuestions')}
              disabled={lockedBy('shuffleQuestions')}
            />
            <Switch
              label={t('teacher.form.shuffleChoices')}
              hint={lockedBy('shuffleChoices') ? lockHint : t('teacher.form.shuffleChoicesHint')}
              checked={values.shuffleChoices}
              onChange={set('shuffleChoices')}
              disabled={lockedBy('shuffleChoices')}
            />
          </div>
        </section>

        <section className="card test-form__section" aria-labelledby="tf-fullscreen">
          <h2 id="tf-fullscreen">{t('teacher.form.fullscreenSection')}</h2>
          <p>
            <strong>{t('teacher.form.fullscreenLabel')}</strong>
          </p>
          <p className="field__hint">{t('teacher.form.fullscreenHint')}</p>
        </section>

        {!isEdit && <p className="field__hint test-form__import-hint">{t('teacher.form.importHint')}</p>}
        <div className="test-form__actions">
          {!isEdit && (
            <Link to={cancelTo} className="btn btn--secondary btn--md">
              <span className="btn__label">{t('common.cancel')}</span>
            </Link>
          )}
          {!completed && (
            <Button type="submit" loading={saving}>
              {isEdit ? t('common.save') : t('teacher.form.create')}
            </Button>
          )}
          {!isEdit && (
            <Button type="button" variant="secondary" icon={<FiUpload aria-hidden="true" />} disabled={saving} onClick={() => save(true)}>
              {t('teacher.form.createAndImport')}
            </Button>
          )}
        </div>
      </form>

      {subjectModal && <NewSubjectModal onClose={() => setSubjectModal(false)} onCreated={onSubjectCreated} />}
    </>
  );
}
