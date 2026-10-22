import { describe, expect, it } from 'vitest';
import {
  blankQuestionForm,
  changeQuestionType,
  effectiveHasFormula,
  formToPayload,
  hasQuestionErrors,
  looksLikeFormula,
  newChoice,
  parseChoiceErrors,
  questionToForm,
  validateQuestionForm,
} from './questionForm';

const form = (type, choices, extra = {}) => ({
  ...blankQuestionForm(),
  type,
  text: 'Savol?',
  choices: choices.map(([text, correct]) => newChoice(text, correct)),
  ...extra,
});

describe('validateQuestionForm', () => {
  it('single: aynan 1 ta to‘g‘ri', () => {
    expect(validateQuestionForm(form('single', [['a', true], ['b', false]])).group).toBe('');
    expect(validateQuestionForm(form('single', [['a', false], ['b', false]])).group).toMatch(/aynan 1/);
    expect(validateQuestionForm(form('single', [['a', true], ['b', true]])).group).toMatch(/aynan 1/);
  });

  it('multiple: kamida 1 ta to‘g‘ri', () => {
    expect(validateQuestionForm(form('multiple', [['a', true], ['b', true], ['c', false]])).group).toBe('');
    expect(validateQuestionForm(form('multiple', [['a', false], ['b', false]])).group).toMatch(/kamida 1/);
  });

  it('true_false: 2 variant va 1 ta to‘g‘ri', () => {
    expect(validateQuestionForm(form('true_false', [['Rost', true], ["Yolg'on", false]])).group).toBe('');
    expect(validateQuestionForm(form('true_false', [['Rost', false], ["Yolg'on", false]])).group).toMatch(/aynan 1/);
    expect(validateQuestionForm(form('true_false', [['Rost', true], ["Yolg'on", false], ['x', false]])).group).toMatch(/aynan 1/);
  });

  it('variantlar soni 2..6', () => {
    expect(validateQuestionForm(form('single', [['a', true]])).group).toMatch(/Kamida 2/);
    const seven = Array.from({ length: 7 }, (_, i) => [`v${i}`, i === 0]);
    expect(validateQuestionForm(form('single', seven)).group).toMatch(/Ko'pi bilan 6/);
    const six = Array.from({ length: 6 }, (_, i) => [`v${i}`, i === 0]);
    expect(validateQuestionForm(form('single', six)).group).toBe('');
  });

  it('bo‘sh matn va bo‘sh variant (indeks bo‘yicha), uzun variant', () => {
    const e = validateQuestionForm(form('single', [['a', true], ['  ', false], ['x'.repeat(501), false]], { text: '  ' }));
    expect(e.fields.text).toMatch(/bo'sh/);
    expect(e.choices[1]).toMatch(/bo'sh/);
    expect(e.choices[2]).toMatch(/500/);
    expect(e.choices[0]).toBeUndefined();
    expect(hasQuestionErrors(e)).toBe(true);
  });

  it.each([['0', true], ['101', true], ['', true], ['1', false], ['100', false], ['0.05', true], ['0.1', false], ['0,9', false], ['2.555', true], ['abc', true]])('ball %j -> xato=%s', (points, bad) => {
    const e = validateQuestionForm(form('single', [['a', true], ['b', false]], { points }));
    expect(Boolean(e.fields.points)).toBe(bad);
  });
});

describe('changeQuestionType', () => {
  it('single -> true_false: Rost/Yolg‘on, to‘g‘ri javob qayta tanlanadi; qaytganda avvalgilari tiklanadi', () => {
    const f = form('single', [['A', true], ['B', false], ['C', false]]);
    const tf = changeQuestionType(f, 'true_false');
    expect(tf.choices.map((c) => c.text)).toEqual(['Rost', "Yolg'on"]);
    expect(tf.choices.every((c) => !c.correct)).toBe(true);
    const back = changeQuestionType(tf, 'single');
    expect(back.choices.map((c) => c.text)).toEqual(['A', 'B', 'C']);
  });

  it('multiple -> single: faqat birinchi to‘g‘ri qoladi', () => {
    const f = form('multiple', [['A', false], ['B', true], ['C', true]]);
    const s = changeQuestionType(f, 'single');
    expect(s.choices.map((c) => c.correct)).toEqual([false, true, false]);
  });

  it('single -> multiple: to‘g‘ri javoblar saqlanadi', () => {
    const f = form('single', [['A', true], ['B', false]]);
    expect(changeQuestionType(f, 'multiple').choices.map((c) => c.correct)).toEqual([true, false]);
  });

  it('bir xil tur — o‘sha obyekt', () => {
    const f = form('single', [['A', true], ['B', false]]);
    expect(changeQuestionType(f, 'single')).toBe(f);
  });
});

describe('formula aniqlash', () => {
  it.each([['$x^2$', true], ['a $$x$$ b', true], ['narxi 5\\$ va 6\\$', false], ['oddiy matn', false], ['$ ', false]])('looksLikeFormula(%j)=%s', (t, v) => {
    expect(looksLikeFormula(t)).toBe(v);
  });

  it('qo‘lda belgilanmagan bo‘lsa avtomatik, belgilangan bo‘lsa qo‘l qiymati', () => {
    expect(effectiveHasFormula({ text: '$x$', choices: [], formulaTouched: false, hasFormula: false })).toBe(true);
    expect(effectiveHasFormula({ text: 'x', choices: [newChoice('$y$')], formulaTouched: false, hasFormula: false })).toBe(true);
    expect(effectiveHasFormula({ text: '$x$', choices: [], formulaTouched: true, hasFormula: false })).toBe(false);
  });
});

describe('payload va yuklash', () => {
  it('payload: tartib (order), trim, has_formula', () => {
    const f = form('multiple', [[' A ', true], ['$B$', false]], { text: ' $q$ ', points: '5', difficulty: 'hard' });
    expect(formToPayload(f)).toEqual({
      question_type: 'multiple',
      text: '$q$',
      has_formula: true,
      difficulty: 'hard',
      points: 5,
      choices: [
        { text: 'A', is_correct: true, order: 0 },
        { text: '$B$', is_correct: false, order: 1 },
      ],
    });
  });

  it('questionToForm: variantlar order bo‘yicha', () => {
    const f = questionToForm({
      question_type: 'single', text: 'q', difficulty: 'easy', points: 2, has_formula: false,
      choices: [{ id: 2, text: 'B', is_correct: false, order: 1 }, { id: 1, text: 'A', is_correct: true, order: 0 }],
    });
    expect(f.choices.map((c) => c.text)).toEqual(['A', 'B']);
    expect(f.points).toBe('2');
    expect(f.formulaTouched).toBe(true);
  });
});

describe('parseChoiceErrors', () => {
  it('matn / matnlar ro‘yxati -> group', () => {
    expect(parseChoiceErrors('Kamida 2 ta variant kerak.').group).toMatch(/Kamida/);
    expect(parseChoiceErrors(['a', 'b']).group).toBe('a b');
  });
  it('[{text:[..]}, {}] -> indeks bo‘yicha', () => {
    const r = parseChoiceErrors([{}, { text: ['Bo‘sh.'] }, {}]);
    expect(r.items).toEqual({ 1: 'Bo‘sh.' });
    expect(r.group).toBe('');
  });
  it('null -> bo‘sh', () => {
    expect(parseChoiceErrors(null)).toEqual({ group: '', items: {} });
  });
});
