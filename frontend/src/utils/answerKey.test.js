import { describe, expect, it } from 'vitest';
import {
  MAX_ACCEPTED,
  addText,
  buildPayload,
  choiceLetter,
  countAnswered,
  initialAnswers,
  isAnswered,
  isDirty,
  letterToIndex,
  mapServerErrors,
  nextUnansweredIndex,
  removeText,
  setText,
  toggleChoice,
} from './answerKey';

const single = (id, correct = []) => ({
  id,
  question_type: 'single',
  choices: [1, 2, 3, 4].map((n, i) => ({ id: id * 10 + n, text: String(n), order: i, is_correct: correct.includes(n) })),
});
const multiple = (id) => ({ ...single(id), question_type: 'multiple' });
const short = (id, accepted = []) => ({ id, question_type: 'short_answer', choices: [], accepted_answers: accepted });

describe('answerKey yordamchilari', () => {
  it('harf <-> indeks', () => {
    expect(choiceLetter(0)).toBe('A');
    expect(choiceLetter(3)).toBe('D');
    expect(letterToIndex('b')).toBe(1);
    expect(letterToIndex('F')).toBe(5);
    expect(letterToIndex('1')).toBe(-1);
    expect(letterToIndex('AB')).toBe(-1);
    expect(letterToIndex('Enter')).toBe(-1);
  });

  it('boshlang‘ich holat: belgilangan javoblar saqlanadi, qisqa javobda kamida bitta maydon', () => {
    const state = initialAnswers([single(1, [2]), short(2), short(3, ['25', 'x'])]);
    expect(state[1]).toEqual({ choices: [12], texts: [] });
    expect(state[2]).toEqual({ choices: [], texts: [''] });
    expect(state[3].texts).toEqual(['25', 'x']);
  });

  it('isAnswered / countAnswered', () => {
    const qs = [single(1), short(2), short(3)];
    const state = initialAnswers(qs);
    expect(countAnswered(qs, state)).toBe(0);
    state[1] = { choices: [11], texts: [] };
    state[2] = { choices: [], texts: ['  '] };
    state[3] = { choices: [], texts: ['', ' 7 '] };
    expect(isAnswered(qs[1], state[2])).toBe(false);
    expect(countAnswered(qs, state)).toBe(2);
  });

  it('toggleChoice: bitta javobli — almashadi va qayta bosilsa olib tashlanadi; ko‘p javobli — qo‘shadi/olib tashlaydi', () => {
    const s = single(1);
    let a = toggleChoice(s, { choices: [], texts: [] }, 11);
    expect(a.choices).toEqual([11]);
    a = toggleChoice(s, a, 12);
    expect(a.choices).toEqual([12]);
    a = toggleChoice(s, a, 12);
    expect(a.choices).toEqual([]);
    const m = multiple(2);
    a = toggleChoice(m, { choices: [], texts: [] }, 21);
    a = toggleChoice(m, a, 23);
    expect(a.choices).toEqual([21, 23]);
    a = toggleChoice(m, a, 21);
    expect(a.choices).toEqual([23]);
  });

  it('qisqa javob maydonlari: qo‘shish (10 tagacha), o‘chirish, kesish', () => {
    let a = { choices: [], texts: [''] };
    a = setText(a, 0, 'x'.repeat(300));
    expect(a.texts[0]).toHaveLength(200);
    for (let i = 0; i < 20; i += 1) a = addText(a);
    expect(a.texts).toHaveLength(MAX_ACCEPTED);
    a = removeText(a, 3);
    expect(a.texts).toHaveLength(MAX_ACCEPTED - 1);
    expect(removeText({ choices: [], texts: ['q'] }, 0).texts).toEqual(['']);
  });

  it('buildPayload: faqat belgilanganlar, qisqa javoblar tozalangan', () => {
    const qs = [single(1), single(2, [3]), multiple(3), short(4), short(5)];
    const state = initialAnswers(qs);
    state[1] = { choices: [11], texts: [] };
    state[3] = { choices: [31, 33], texts: [] };
    state[5] = { choices: [], texts: [' 42 ', '', 'qirq ikki'] };
    expect(buildPayload(qs, state)).toEqual([
      { question_id: 1, choice_ids: [11] },
      { question_id: 2, choice_ids: [23] },
      { question_id: 3, choice_ids: [31, 33] },
      { question_id: 5, accepted_answers: ['42', 'qirq ikki'] },
    ]);
  });

  it('isDirty: tartibdan mustaqil, bo‘sh matnlarga e’tibor bermaydi', () => {
    const qs = [single(1, [1]), short(2, ['a'])];
    const init = initialAnswers(qs);
    expect(isDirty(init, initialAnswers(qs))).toBe(false);
    expect(isDirty(init, { ...init, 1: { choices: [12], texts: [] } })).toBe(true);
    expect(isDirty(init, { ...init, 2: { choices: [], texts: ['a', '  '] } })).toBe(false);
    expect(isDirty(init, { ...init, 2: { choices: [], texts: ['b'] } })).toBe(true);
  });

  it('nextUnansweredIndex: aylanib topadi', () => {
    const qs = [single(1), single(2), single(3)];
    const state = initialAnswers(qs);
    state[1] = { choices: [11], texts: [] };
    state[3] = { choices: [31], texts: [] };
    expect(nextUnansweredIndex(qs, state, -1)).toBe(1);
    expect(nextUnansweredIndex(qs, state, 1)).toBe(1); // aylanib o‘ziga qaytadi
    state[2] = { choices: [21], texts: [] };
    expect(nextUnansweredIndex(qs, state, 0)).toBe(-1);
  });

  it('mapServerErrors', () => {
    const { byQuestion, general } = mapServerErrors({
      errors: [{ question_id: 4, errors: ['a', 'b'] }, { question_id: null, errors: ['umumiy'] }],
    });
    expect(byQuestion).toEqual({ 4: 'a b' });
    expect(general).toBe('umumiy');
    expect(mapServerErrors(null)).toEqual({ byQuestion: {}, general: '' });
  });
});
