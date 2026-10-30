import { translate } from '../i18n/core';
import { POINTS_MAX, POINTS_MIN, formatPoints, parsePoints } from './formatScore';

// Savol muharriri mantig'i (backend QuestionSerializer qoidalari bilan bir xil). Ball kasr bo'lishi mumkin (0.1..100, <= 2 kasr belgi).

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;
export const CHOICE_MAX_LENGTH = 500; // Choice.text CharField(max_length=500)
// Qisqa javob (short_answer): qabul qilinadigan javoblar (backend: <= 10 ta, har biri <= 200 belgi)
export const MAX_ACCEPTED_ANSWERS = 10;
export const ACCEPTED_ANSWER_MAX_LENGTH = 200;
export { POINTS_MAX, POINTS_MIN };
// Rost/Yolg'on variant matni — o'qituvchi tilida saqlanadi (backend ma'lumoti bo'ladi).
export const trueFalseTexts = () => [translate('questions.form.trueFalse.true'), translate('questions.form.trueFalse.false')];

let seq = 0;
const nextKey = () => `c${(seq += 1)}`;

export const newChoice = (text = '', correct = false) => ({ key: nextKey(), text, correct });

const blankChoices = (n = 4) => Array.from({ length: n }, () => newChoice());
const trueFalseChoices = () => trueFalseTexts().map((t) => newChoice(t));

/** Matnda `$...$` (yoki `$$...$$`) formula bormi — has_formula'ni avtomatik taklif qilish uchun. */
export function looksLikeFormula(text) {
  return /(^|[^\\])\$[^$\n]+\$/.test(String(text ?? ''));
}

export function blankQuestionForm(defaults = {}) {
  return {
    type: 'single',
    text: '',
    difficulty: 'medium',
    points: '1',
    choices: blankChoices(),
    answers: [''], // qisqa javob: qabul qilinadigan javoblar (1-chisi asosiy)
    customChoices: null, // true_false'ga o'tishdan oldingi variantlar (qaytganda tiklanadi)
    hasFormula: false,
    formulaTouched: false,
    ...defaults,
  };
}

export function questionToForm(q) {
  const choices = [...(q.choices || [])]
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .map((c) => newChoice(c.text, Boolean(c.is_correct)));
  return {
    type: q.question_type,
    text: q.text ?? '',
    difficulty: q.difficulty ?? 'medium',
    points: formatPoints(q.points ?? 1),
    choices: choices.length ? choices : blankChoices(),
    answers: Array.isArray(q.accepted_answers) && q.accepted_answers.length ? [...q.accepted_answers] : [''],
    customChoices: null,
    hasFormula: Boolean(q.has_formula),
    // Mavjud savolda foydalanuvchi qiymatiga tegmaymiz (avtomatik taklif faqat qo'lda o'zgartirilmagan yangi savolda).
    formulaTouched: true,
  };
}

/** has_formula: qo'lda belgilangan bo'lsa o'sha, aks holda matn/variantlardan avtomatik. */
export function effectiveHasFormula(form) {
  if (form.formulaTouched) return form.hasFormula;
  if (form.type === 'short_answer') return looksLikeFormula(form.text); // variantlar yashirin
  return looksLikeFormula(form.text) || form.choices.some((c) => looksLikeFormula(c.text));
}

/**
 * Savol turini almashtiradi (variantlar mosga keltiriladi):
 *  - true_false: 2 ta qulflangan variant ("Rost"/"Yolg'on"), to'g'ri javob qayta tanlanadi; avvalgilari saqlanadi.
 *  - single: bir nechta to'g'ri bo'lsa faqat birinchisi qoladi.
 */
export function changeQuestionType(form, nextType) {
  if (nextType === form.type) return form;
  let { choices, customChoices } = form;
  if (nextType === 'true_false') {
    customChoices = choices;
    choices = trueFalseChoices();
  } else {
    if (form.type === 'true_false') {
      choices = customChoices && customChoices.length ? customChoices : blankChoices();
      customChoices = null;
    }
    if (nextType === 'single') {
      const first = choices.findIndex((c) => c.correct);
      choices = choices.map((c, i) => ({ ...c, correct: i === first }));
    }
  }
  return { ...form, type: nextType, choices, customChoices };
}

/**
 * @returns {{ fields: Record<string,string>, choices: Record<number,string>, group: string }}
 *   fields — text/points; choices — variant indeksi -> xato; group — variantlar to'plami haqida umumiy xato.
 */
export function validateQuestionForm(form) {
  const fields = {};
  const choiceErrors = {};
  let group = '';

  if (!form.text.trim()) fields.text = translate('questions.form.errors.textEmpty');

  const parsedPoints = parsePoints(form.points);
  if (parsedPoints.error) fields.points = parsedPoints.error;

  if (form.type === 'short_answer') {
    // Variantlar yo'q: kamida 1 ta bo'sh bo'lmagan javob; har biri <= 200 belgi, ko'pi bilan 10 ta (bo'sh qatorlar tashlanadi)
    const filled = form.answers.map((a, i) => ({ text: a.trim(), i })).filter((a) => a.text);
    if (filled.length === 0) fields.answers = translate('questions.form.errors.answerRequired');
    else if (filled.length > MAX_ACCEPTED_ANSWERS) fields.answers = translate('questions.form.errors.tooManyAnswers', { max: MAX_ACCEPTED_ANSWERS });
    filled.forEach((a) => {
      if (a.text.length > ACCEPTED_ANSWER_MAX_LENGTH) choiceErrors[a.i] = translate('questions.form.errors.answerTooLong', { max: ACCEPTED_ANSWER_MAX_LENGTH });
    });
    return { fields, choices: choiceErrors, group };
  }

  const { choices } = form;
  const correct = choices.filter((c) => c.correct).length;
  choices.forEach((c, i) => {
    if (!c.text.trim()) choiceErrors[i] = translate('questions.form.errors.choiceEmpty');
    else if (c.text.trim().length > CHOICE_MAX_LENGTH) choiceErrors[i] = translate('questions.form.errors.choiceTooLong', { max: CHOICE_MAX_LENGTH });
  });

  if (choices.length < MIN_CHOICES) group = translate('questions.form.errors.minChoices', { min: MIN_CHOICES });
  else if (choices.length > MAX_CHOICES) group = translate('questions.form.errors.maxChoices', { max: MAX_CHOICES });
  else if (form.type === 'single' && correct !== 1) group = translate('questions.form.errors.singleCorrect');
  else if (form.type === 'multiple' && correct < 1) group = translate('questions.form.errors.multipleCorrect');
  else if (form.type === 'true_false' && (choices.length !== 2 || correct !== 1)) {
    group = translate('questions.form.errors.trueFalseCorrect');
  }

  return { fields, choices: choiceErrors, group };
}

export const hasQuestionErrors = (e) => Object.keys(e.fields).length > 0 || Object.keys(e.choices).length > 0 || Boolean(e.group);

/** Qisqa javob: bo'sh qatorlarsiz, kesilgan, takrorsiz (aynan bir xil) javoblar ro'yxati. */
export const cleanAnswers = (answers) => [...new Set((answers || []).map((a) => a.trim()).filter(Boolean))];

export function formToPayload(form) {
  if (form.type === 'short_answer') {
    return {
      question_type: 'short_answer',
      text: form.text.trim(),
      has_formula: effectiveHasFormula(form),
      difficulty: form.difficulty,
      points: parsePoints(form.points).value,
      accepted_answers: cleanAnswers(form.answers),
      choices: [],
    };
  }
  return {
    question_type: form.type,
    text: form.text.trim(),
    has_formula: effectiveHasFormula(form),
    difficulty: form.difficulty,
    points: parsePoints(form.points).value, // RAQAM (kasr bo'lishi mumkin: 0.9); vergul ham qabul qilingan
    choices: form.choices.map((c, i) => ({ text: c.text.trim(), is_correct: Boolean(c.correct), order: i })),
  };
}

/** Saqlanmagan o'zgarish bormi (yopishdan oldin ogohlantirish uchun). */
export function snapshot(form, imageName = '', removeImage = false) {
  return JSON.stringify([
    form.type,
    form.text,
    form.difficulty,
    form.points,
    form.choices.map((c) => [c.text, c.correct]),
    form.answers,
    effectiveHasFormula(form),
    imageName,
    removeImage,
  ]);
}

/**
 * Backend `choices` xatosini ajratadi. Shakllar: "matn" | ["matn"] | [{text:["..."]}, {}, ...].
 * @returns {{ group: string, items: Record<number,string> }}
 */
export function parseChoiceErrors(raw) {
  const out = { group: '', items: {} };
  if (raw == null) return out;
  const text = (v) => (Array.isArray(v) ? v.map(text).join(' ') : v && typeof v === 'object' ? Object.values(v).map(text).join(' ') : String(v));
  if (typeof raw === 'string') {
    out.group = raw;
  } else if (Array.isArray(raw)) {
    const hasObjects = raw.some((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (!hasObjects) {
      out.group = text(raw);
    } else {
      raw.forEach((item, i) => {
        const msg = item && typeof item === 'object' ? text(item).trim() : '';
        if (msg) out.items[i] = msg;
      });
    }
  } else if (typeof raw === 'object') {
    out.group = text(raw);
  }
  return out;
}
