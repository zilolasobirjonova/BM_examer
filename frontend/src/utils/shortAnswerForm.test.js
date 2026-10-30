import { describe, expect, it, vi } from 'vitest';
import AutosaveEngine, { answerPayload } from '../hooks/autosaveEngine';
import { blankQuestionForm, changeQuestionType, formToPayload, hasQuestionErrors, questionToForm, validateQuestionForm } from './questionForm';

const shortForm = (answers, extra = {}) => ({ ...blankQuestionForm(), type: 'short_answer', text: 'Savol?', answers, ...extra });

describe('qisqa javob: savol formasi', () => {
  it('kamida 1 ta bo‘sh bo‘lmagan javob shart; bo‘sh qatorlar tashlanadi', () => {
    expect(hasQuestionErrors(validateQuestionForm(shortForm(['', '  '])))).toBe(true);
    expect(validateQuestionForm(shortForm(['25', ''])).fields.answers).toBeUndefined();
    expect(hasQuestionErrors(validateQuestionForm(shortForm(['25', ''])))).toBe(false);
  });

  it('juda uzun javob va 10 tadan ko‘p javob xato', () => {
    expect(validateQuestionForm(shortForm(['x'.repeat(201)])).choices[0]).toBeTruthy();
    expect(validateQuestionForm(shortForm(Array.from({ length: 11 }, (_, i) => String(i + 1)))).fields.answers).toBeTruthy();
  });

  it('payload: variantlarsiz, tozalangan va takrorsiz accepted_answers', () => {
    const p = formToPayload(shortForm([' 25 ', '', '25', 'x=25']));
    expect(p.question_type).toBe('short_answer');
    expect(p.accepted_answers).toEqual(['25', 'x=25']);
    expect(p.choices).toEqual([]);
  });

  it('questionToForm accepted_answers dan javoblarni oladi; tur almashtirish variantlarni saqlaydi', () => {
    const f = questionToForm({ question_type: 'short_answer', text: 'q', points: 1, accepted_answers: ['a', 'b'], choices: [] });
    expect(f.answers).toEqual(['a', 'b']);
    const toSingle = changeQuestionType(f, 'single');
    expect(toSingle.type).toBe('single');
    expect(toSingle.choices.length).toBeGreaterThanOrEqual(2);
  });

  it('mavjud turlar payloadi accepted_answers yubormaydi', () => {
    const p = formToPayload({ ...blankQuestionForm(), text: 'q', choices: blankQuestionForm().choices.map((c, i) => ({ ...c, text: `v${i}`, correct: i === 0 })) });
    expect(p).not.toHaveProperty('accepted_answers');
  });
});

describe('qisqa javob: avto-saqlash dvigateli', () => {
  it('matn text_answer sifatida, massiv selected_choices sifatida', () => {
    expect(answerPayload(5, '25')).toEqual({ question_id: 5, text_answer: '25' });
    expect(answerPayload(5, [1, 2])).toEqual({ question_id: 5, selected_choices: [1, 2] });
  });

  it('matn saqlanadi (debounce), tiklanadi va bo‘sh matn javobni o‘chiradi', async () => {
    vi.useFakeTimers();
    const saveFn = vi.fn().mockResolvedValue({});
    const engine = new AutosaveEngine({ saveFn, initialSaved: { 7: 'eski' }, retryDelays: [10] });
    engine.start();
    expect(engine.getSnapshot().answers[7]).toBe('eski');
    engine.set(7, '8', { debounce: 600 });
    engine.set(7, '83 ', { debounce: 600 });
    expect(saveFn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(650);
    expect(saveFn).toHaveBeenCalledTimes(1);
    expect(saveFn.mock.calls[0].slice(0, 2)).toEqual([7, '83 ']);
    engine.set(7, '   ');
    await vi.advanceTimersByTimeAsync(10);
    expect(saveFn.mock.calls[1].slice(0, 2)).toEqual([7, []]);
    expect(engine.getSnapshot().answers[7]).toBeUndefined();
    engine.set(8, '1');
    expect(engine.getSubmitAnswers()).toContainEqual({ question_id: 8, text_answer: '1' });
    engine.halt();
    vi.useRealTimers();
  });
});
