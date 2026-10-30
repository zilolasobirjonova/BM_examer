import { useEffect, useId, useRef, useState } from 'react';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { createBankQuestion } from '../../api/banks';
import { createQuestion, deleteQuestionImage, updateQuestion, uploadQuestionImage } from '../../api/questions';
import { Button, ConfirmModal, FileInput, Input, Modal, RadioGroup, Select, Switch, Textarea } from '../../components/common';
import MathRenderer from '../../components/common/MathRenderer';
import { errorWithHint, parseApiError } from '../../utils/extractApiError';
import { useT } from '../../i18n';
import { IMAGE_TYPES, validateImageFile } from '../../utils/image';
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../utils/labels';
import {
  ACCEPTED_ANSWER_MAX_LENGTH,
  MAX_ACCEPTED_ANSWERS,
  MAX_CHOICES,
  MIN_CHOICES,
  POINTS_MAX,
  POINTS_MIN,
  blankQuestionForm,
  changeQuestionType,
  effectiveHasFormula,
  formToPayload,
  hasQuestionErrors,
  looksLikeFormula,
  newChoice,
  parseChoiceErrors,
  questionToForm,
  snapshot,
  validateQuestionForm,
} from '../../utils/questionForm';

const NO_ERRORS = { fields: {}, choices: {}, group: '' };
const letter = (i) => String.fromCharCode(65 + i);

/**
 * Savol qo'shish/tahrirlash oynasi.
 * Saqlash ketma-ketligi: avval SAVOL (POST/PATCH), keyin RASM (alohida endpoint). Rasm xatosida savol allaqachon
 * saqlangan — oyna ochiq qoladi, aniq xabar chiqadi va qayta urinish takroriy savol YARATMAYDI (PATCH ga o'tadi).
 */
/** `bankId` berilsa savol bankka, aks holda `testId` testga yaratiladi (tahrirlash ikkalasida bir xil: PATCH /questions/{id}/). */
export default function QuestionEditorModal({ testId, bankId, question, onClose, onSaved }) {
  const t = useT();
  const TYPE_OPTIONS = Object.entries(QUESTION_TYPE_LABELS).map(([value, text]) => ({ value, label: text }));
  const DIFFICULTY_OPTIONS = Object.entries(DIFFICULTY_LABELS).map(([value, text]) => ({ value, label: text }));
  const isEdit = Boolean(question);
  const uid = useId();
  const [form, setForm] = useState(() => (question ? questionToForm(question) : blankQuestionForm()));
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const previewRef = useRef(null);
  const [imageError, setImageError] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  // Birinchi muvaffaqiyatli saqlangan savol (rasm xatosidan keyin takror yaratmaslik uchun): ref — mantiq, state — render.
  const savedRef = useRef(null);
  const [savedQuestion, setSavedQuestion] = useState(null);
  const createdRef = useRef(false);
  const formRef = useRef(null);
  const textRef = useRef(null);
  const [initialSnap, setInitialSnap] = useState(() => snapshot(form));

  const currentImage = savedQuestion ? savedQuestion.image : question?.image;
  const hasFormula = effectiveHasFormula(form);
  const autoFormula = !form.formulaTouched && hasFormula;
  const tf = form.type === 'true_false';
  const shortAnswer = form.type === 'short_answer';
  const dirty = snapshot(form, imageFile?.name || '', removeImage) !== initialSnap;

  useEffect(() => {
    if (!focusNonce) return;
    const root = formRef.current;
    const target = root?.querySelector('[aria-invalid="true"]') || root?.querySelector('[data-error-focus]');
    target?.focus();
  }, [focusNonce]);

  const remember = (q) => {
    savedRef.current = q;
    setSavedQuestion(q);
  };

  // Tanlangan rasmning vaqtinchalik preview manzili: tanlashda yaratiladi, almashganda/yopilganda bo'shatiladi.
  const setPreview = (file) => {
    if (previewRef.current) URL.revokeObjectURL?.(previewRef.current);
    const url = file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
    previewRef.current = url;
    setPreviewUrl(url);
  };
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL?.(previewRef.current);
    },
    [],
  );

  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));
  const setChoice = (index, changes) => setForm((f) => ({ ...f, choices: f.choices.map((c, i) => (i === index ? { ...c, ...changes } : c)) }));
  const clearError = (kind, key) => setErrors((e) => (e[kind][key] ? { ...e, [kind]: { ...e[kind], [key]: undefined } } : e));

  const onTypeChange = (type) => {
    setForm((f) => changeQuestionType(f, type));
    setErrors((e) => ({ ...e, group: '' }));
  };

  const setCorrect = (index, checked) =>
    setForm((f) => ({
      ...f,
      choices: f.choices.map((c, i) => (f.type === 'multiple' ? (i === index ? { ...c, correct: checked } : c) : { ...c, correct: i === index })),
    }));

  const setAnswer = (index, value) => setForm((f) => ({ ...f, answers: f.answers.map((a, i) => (i === index ? value : a)) }));
  const addAnswer = () => setForm((f) => (f.answers.length >= MAX_ACCEPTED_ANSWERS ? f : { ...f, answers: [...f.answers, ''] }));
  const removeAnswer = (index) => setForm((f) => (f.answers.length <= 1 ? f : { ...f, answers: f.answers.filter((_, i) => i !== index) }));

  const addChoice = () => setForm((f) => (f.choices.length >= MAX_CHOICES ? f : { ...f, choices: [...f.choices, newChoice()] }));
  const removeChoice = (index) => setForm((f) => (f.choices.length <= MIN_CHOICES ? f : { ...f, choices: f.choices.filter((_, i) => i !== index) }));

  const onPickImage = (file) => {
    if (!file) {
      setImageFile(null);
      setPreview(null);
      setImageError('');
      return;
    }
    const problem = validateImageFile(file);
    if (problem) {
      setImageFile(null);
      setPreview(null);
      setImageError(problem);
      return;
    }
    setImageError('');
    setImageFile(file);
    setPreview(file);
    setRemoveImage(false);
  };

  const applyBackendError = (err) => {
    const parsed = parseApiError(err);
    const data = err?.response?.data;
    const next = { fields: {}, choices: {}, group: '' };
    let bannerText = '';
    if (data && typeof data === 'object' && !Array.isArray(data) && 'choices' in data) {
      const c = parseChoiceErrors(data.choices);
      next.choices = c.items;
      next.group = c.group;
    }
    const known = ['choices', 'text', 'points', 'accepted_answers'];
    Object.entries(parsed.fieldErrors).forEach(([key, msg]) => {
      if (key === 'text' || key === 'points') next.fields[key] = msg;
      else if (key === 'accepted_answers') next.fields.answers = msg;
      else if (!known.includes(key)) bannerText = bannerText || `${key}: ${msg}`;
    });
    const mappedSomething = Object.keys(next.fields).length || Object.keys(next.choices).length || next.group;
    if (!mappedSomething && !bannerText) bannerText = errorWithHint(err);
    setErrors(next);
    setBanner(bannerText);
    setFocusNonce((n) => n + 1);
  };

  const save = async (addAnother = false) => {
    if (saving) return;
    const v = validateQuestionForm(form);
    if (hasQuestionErrors(v)) {
      setErrors(v);
      setBanner('');
      setFocusNonce((n) => n + 1);
      return;
    }
    setSaving(true);
    setBanner('');
    setErrors(NO_ERRORS);
    const payload = formToPayload(form);
    let saved = savedRef.current || question;
    try {
      const wasNew = !saved;
      saved = saved ? await updateQuestion(saved.id, payload) : await (bankId != null ? createBankQuestion(bankId, payload) : createQuestion(testId, payload));
      if (wasNew) createdRef.current = true;
      remember(saved);
    } catch (err) {
      applyBackendError(err);
      setSaving(false);
      return;
    }

    try {
      if (imageFile) {
        saved = await uploadQuestionImage(saved.id, imageFile);
        remember(saved);
      } else if (removeImage && saved.image) {
        await deleteQuestionImage(saved.id);
        saved = { ...saved, image: null };
        remember(saved);
      }
    } catch (err) {
      // Savol saqlandi, rasm — yo'q. Ro'yxat orqada yangilanadi; oyna ochiq qoladi.
      onSaved(saved, { isNew: createdRef.current, partial: true });
      const what = removeImage && !imageFile ? t('questions.editor.imageNotRemoved') : t('questions.editor.imageNotUploaded');
      const parsed = parseApiError(err);
      setBanner(t('questions.editor.imageBanner', { what, error: parsed.fieldErrors.image || parsed.message }));
      setFocusNonce((n) => n + 1);
      setSaving(false);
      return;
    }

    onSaved(saved, { isNew: createdRef.current, addAnother });
    if (addAnother) {
      const next = blankQuestionForm({ type: form.type === 'true_false' ? 'single' : form.type, difficulty: form.difficulty, points: form.points });
      setForm(next);
      setInitialSnap(snapshot(next));
      remember(null);
      createdRef.current = false;
      setImageFile(null);
      setPreview(null);
      setRemoveImage(false);
      setImageError('');
      setSaving(false);
      textRef.current?.focus();
    }
  };

  const requestClose = () => {
    if (saving) return;
    if (dirty && !savedQuestion) setConfirmClose(true);
    else onClose();
  };

  const radioName = `${uid}-correct`;

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={isEdit ? t('questions.editor.titleEdit') : t('questions.editor.titleAdd')}
        size="lg"
        closeOnBackdrop={false}
        closeOnEsc={!confirmClose}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              {t('common.cancel')}
            </Button>
            {!isEdit && !savedQuestion && (
              <Button variant="secondary" onClick={() => save(true)} disabled={saving}>
                {t('questions.editor.saveAndAdd')}
              </Button>
            )}
            <Button type="submit" form="question-form" loading={saving}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        {banner && (
          <p className="form-banner" role="alert" data-error-focus tabIndex={-1}>
            {banner}
          </p>
        )}
        <form
          id="question-form"
          ref={formRef}
          className="qeditor"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
        >
          <RadioGroup
            legend={t('questions.editor.type')}
            layout="inline"
            value={form.type}
            onChange={onTypeChange}
            options={TYPE_OPTIONS}
            hint={t(`questions.editor.typeHint.${form.type}`)}
          />

          <Textarea
            ref={textRef}
            label={t('questions.editor.text')}
            required
            rows={4}
            value={form.text}
            onChange={(e) => {
              patch({ text: e.target.value });
              clearError('fields', 'text');
            }}
            error={errors.fields.text}
            hint={t('questions.editor.textHint')}
          />
          {form.text.trim() && (
            <div className="qeditor__preview" role="group" aria-label={t('questions.editor.previewAria')}>
              <span className="qeditor__preview-label">{t('questions.editor.preview')}</span>
              <MathRenderer as="div" text={form.text} />
            </div>
          )}

          <Switch
            label={t('questions.editor.hasFormula')}
            checked={hasFormula}
            onChange={(checked) => patch({ hasFormula: checked, formulaTouched: true })}
            hint={autoFormula ? t('questions.editor.formulaAuto') : t('questions.editor.formulaHint')}
          />

          <div className="form-grid">
            {/* type="text" + inputMode="decimal": type="number" vergulni ("0,9") qabul qilmaydi (brauzer tiliga bog'liq). */}
            <Input
              label={t('questions.editor.points')}
              required
              type="text"
              inputMode="decimal"
              autoComplete="off"
              maxLength={6}
              value={form.points}
              onChange={(e) => {
                patch({ points: e.target.value.replace(/[^\d.,]/g, '') });
                clearError('fields', 'points');
              }}
              error={errors.fields.points}
              hint={t('questions.editor.pointsHint', { min: POINTS_MIN, max: POINTS_MAX })}
            />
            <Select label={t('questions.editor.difficulty')} value={form.difficulty} onChange={(difficulty) => patch({ difficulty })} options={DIFFICULTY_OPTIONS} />
          </div>

          {shortAnswer ? (
            <fieldset className="qeditor__choices qeditor__answers">
              <legend className="radio-group__legend">
                {t('questions.editor.shortAnswer.heading')} <span className="field__required" aria-hidden="true">*</span>
              </legend>
              <p className="field__hint">{t('questions.editor.shortAnswer.hint', { max: MAX_ACCEPTED_ANSWERS })}</p>
              {errors.fields.answers && (
                <p className="field__error" role="alert">
                  {errors.fields.answers}
                </p>
              )}
              <ul className="qeditor__choice-list">
                {form.answers.map((a, i) => (
                  <li key={i} className="qchoice-edit qchoice-edit--answer">
                    <div className="qchoice-edit__field">
                      <Input
                        label={i === 0 ? t('questions.editor.shortAnswer.primary') : t('questions.editor.shortAnswer.extra', { n: i + 1 })}
                        value={a}
                        required={i === 0}
                        maxLength={ACCEPTED_ANSWER_MAX_LENGTH + 20}
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        placeholder={i === 0 ? t('questions.editor.shortAnswer.placeholder') : undefined}
                        error={errors.choices[i]}
                        hint={i === 0 && !errors.choices[i] ? t('questions.editor.shortAnswer.primaryHint') : undefined}
                        onChange={(e) => {
                          setAnswer(i, e.target.value);
                          clearError('choices', i);
                          clearError('fields', 'answers');
                        }}
                      />
                    </div>
                    {i > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="qchoice-edit__remove"
                        icon={<FiTrash2 aria-hidden="true" />}
                        onClick={() => removeAnswer(i)}
                        aria-label={t('questions.editor.shortAnswer.remove', { n: i + 1 })}
                      />
                    )}
                  </li>
                ))}
              </ul>
              <Button variant="secondary" size="sm" icon={<FiPlus aria-hidden="true" />} onClick={addAnswer} disabled={form.answers.length >= MAX_ACCEPTED_ANSWERS}>
                {t('questions.editor.shortAnswer.add')}
              </Button>
            </fieldset>
          ) : (
          <fieldset className="qeditor__choices">
            <legend className="radio-group__legend">
              {t('questions.editor.choices')} <span className="field__required" aria-hidden="true">*</span>
            </legend>
            <p className="field__hint">
              {tf
                ? t('questions.editor.choicesLocked')
                : t('questions.editor.choicesHint', {
                    min: MIN_CHOICES,
                    max: MAX_CHOICES,
                    n: form.choices.length,
                    mark: form.type === 'multiple' ? t('questions.editor.markMultiple') : t('questions.editor.markSingle'),
                  })}
            </p>
            {errors.group && (
              <p className="field__error" role="alert" data-error-focus tabIndex={-1}>
                {errors.group}
              </p>
            )}
            <ul className="qeditor__choice-list">
              {form.choices.map((c, i) => {
                const err = errors.choices[i];
                return (
                  <li key={c.key} className="qchoice-edit">
                    <label className={`qchoice-edit__correct ${c.correct ? 'is-checked' : ''}`}>
                      <input
                        type={form.type === 'multiple' ? 'checkbox' : 'radio'}
                        name={radioName}
                        checked={c.correct}
                        aria-label={t('questions.editor.correctAria', { letter: letter(i) })}
                        onChange={(e) => {
                          setCorrect(i, e.target.checked);
                          setErrors((cur) => (cur.group ? { ...cur, group: '' } : cur));
                        }}
                      />
                      <span>{t('questions.editor.correct')}</span>
                    </label>
                    <div className="qchoice-edit__field">
                      <Input
                        label={t('questions.editor.choiceLabel', { letter: letter(i) })}
                        value={c.text}
                        readOnly={tf}
                        maxLength={500}
                        autoComplete="off"
                        error={err}
                        onChange={(e) => {
                          setChoice(i, { text: e.target.value });
                          clearError('choices', i);
                        }}
                      />
                      {!tf && looksLikeFormula(c.text) && (
                        <div className="qeditor__preview qeditor__preview--inline" aria-label={t('questions.editor.choicePreview', { letter: letter(i) })} role="group">
                          <MathRenderer text={c.text} />
                        </div>
                      )}
                    </div>
                    {!tf && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="qchoice-edit__remove"
                        icon={<FiTrash2 aria-hidden="true" />}
                        onClick={() => removeChoice(i)}
                        disabled={form.choices.length <= MIN_CHOICES}
                        aria-label={t('questions.editor.choiceRemove', { letter: letter(i) })}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
            {!tf && (
              <Button variant="secondary" size="sm" icon={<FiPlus aria-hidden="true" />} onClick={addChoice} disabled={form.choices.length >= MAX_CHOICES}>
                {t('questions.editor.addChoice')}
              </Button>
            )}
          </fieldset>
          )}

          <fieldset className="qeditor__image">
            <legend className="radio-group__legend">{t('questions.editor.image')}</legend>
            {currentImage && !imageFile && !removeImage && (
              <div className="qeditor__image-current">
                <img src={currentImage} alt={t('questions.editor.imageCurrentAlt')} decoding="async" />
                <Button variant="secondary" size="sm" icon={<FiTrash2 aria-hidden="true" />} onClick={() => setRemoveImage(true)}>
                  Rasmni olib tashlash
                </Button>
              </div>
            )}
            {currentImage && removeImage && !imageFile && (
              <p className="form-note-box" role="status">
                <span>{t('questions.editor.imageWillRemove')}</span>
                <Button variant="ghost" size="sm" onClick={() => setRemoveImage(false)}>
                  Bekor qilish
                </Button>
              </p>
            )}
            {imageFile && previewUrl && (
              <div className="qeditor__image-current">
                <img src={previewUrl} alt={t('questions.editor.imageSelectedAlt')} decoding="async" />
              </div>
            )}
            <FileInput
              label={currentImage && !removeImage ? t('questions.editor.imageReplace') : t('questions.editor.imagePick')}
              accept={IMAGE_TYPES.join(',')}
              value={imageFile}
              onChange={onPickImage}
              error={imageError}
              hint={t('questions.editor.imageHint')}
              clearLabel={t('questions.editor.imageClear')}
            />
          </fieldset>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmClose}
        danger
        title={t('questions.editor.closeTitle')}
        confirmLabel={t('questions.editor.closeConfirm')}
        cancelLabel={t('questions.editor.closeKeep')}
        onConfirm={() => onClose()}
        onCancel={() => setConfirmClose(false)}
      >
        <p>{t('questions.editor.closeBody')}</p>
      </ConfirmModal>
    </>
  );
}
