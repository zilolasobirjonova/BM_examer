import { describe, expect, it } from 'vitest';
import {
  EMPTY_TEST_FORM,
  attemptsToMode,
  attemptsValue,
  formToPayload,
  lockedFields,
  testToForm,
  validateTestForm,
} from './testForm';

const valid = (extra = {}) => ({ ...EMPTY_TEST_FORM, title: 'Algebra', subject: '3', ...extra });

describe('validateTestForm (backend qoidalari)', () => {
  it('yaroqli forma — xato yo‘q', () => {
    expect(validateTestForm(valid())).toEqual({});
  });

  it('nom majburiy va 200 belgigacha', () => {
    expect(validateTestForm(valid({ title: '   ' })).title).toMatch(/majburiy/);
    expect(validateTestForm(valid({ title: 'a'.repeat(201) })).title).toMatch(/200/);
    expect(validateTestForm(valid({ title: 'a'.repeat(200) })).title).toBeUndefined();
  });

  it('fan majburiy', () => {
    expect(validateTestForm(valid({ subject: '' })).subject).toMatch(/tanlang/i);
  });

  it.each([['0', true], ['601', true], ['', true], ['abc', true], ['1.5', true], ['1', false], ['600', false], ['45', false]])(
    'davomiylik %j -> xato=%s',
    (duration, bad) => {
      expect(Boolean(validateTestForm(valid({ duration })).duration)).toBe(bad);
    },
  );

  it('maxsus urinish soni 1..100 (0 va 101 yaroqsiz)', () => {
    const base = valid({ attemptsMode: 'custom' });
    expect(validateTestForm({ ...base, attemptsCustom: '0' }).attemptsCustom).toMatch(/Cheksiz/);
    expect(validateTestForm({ ...base, attemptsCustom: '101' }).attemptsCustom).toBeDefined();
    expect(validateTestForm({ ...base, attemptsCustom: '' }).attemptsCustom).toBeDefined();
    expect(validateTestForm({ ...base, attemptsCustom: '1' }).attemptsCustom).toBeUndefined();
    expect(validateTestForm({ ...base, attemptsCustom: '100' }).attemptsCustom).toBeUndefined();
  });

  it('tezkor tanlovda maxsus qiymat tekshirilmaydi', () => {
    expect(validateTestForm(valid({ attemptsMode: '2', attemptsCustom: 'zzz' }))).toEqual({});
  });
});

describe('payload va forma almashtirish', () => {
  it('require_fullscreen: testToForm va payload (default false, bor bo‘lsa true)', () => {
    expect(testToForm({ title: 'T', subject: 1, duration_minutes: 10, max_attempts: 1 }).requireFullscreen).toBe(false);
    expect(testToForm({ title: 'T', subject: 1, duration_minutes: 10, max_attempts: 1, require_fullscreen: true }).requireFullscreen).toBe(true);
    expect(formToPayload(valid({ requireFullscreen: true })).require_fullscreen).toBe(true);
    expect(formToPayload(valid({})).require_fullscreen).toBe(false);
  });

  it('payload backend nomlari bilan', () => {
    expect(formToPayload(valid({ title: '  Test  ', description: ' izoh ', duration: '45', attemptsMode: 'unlimited', showResults: 'detailed', shuffleChoices: true }))).toEqual({
      title: 'Test',
      description: 'izoh',
      subject: 3,
      duration_minutes: 45,
      difficulty: 'medium',
      max_attempts: 0,
      show_results: 'detailed',
      shuffle_questions: true,
      shuffle_choices: true,
      require_fullscreen: false,
      grade_levels: [],
      language: '',
      language_level: '',
      access: 'code',
    });
  });

  it('til/daraja: til yo‘q bo‘lsa ikkalasi bo‘sh; yaroqsiz qiymat tashlanadi; validatsiya; testToForm', () => {
    expect(formToPayload(valid({ language: 'en', languageLevel: 'B1' }))).toMatchObject({ language: 'en', language_level: 'B1' });
    expect(formToPayload(valid({ language: '', languageLevel: 'B1' }))).toMatchObject({ language: '', language_level: '' });
    expect(validateTestForm(valid({ language: 'ru', languageLevel: '' })).languageLevel).toMatch(/darajani ham tanlang/);
    expect(validateTestForm(valid({ language: 'ru', languageLevel: 'C1' })).languageLevel).toBeUndefined();
    expect(validateTestForm(valid({ language: '' })).languageLevel).toBeUndefined();
    expect(testToForm({ language: 'ru', language_level: 'A2+' })).toMatchObject({ language: 'ru', languageLevel: 'A2+' });
    expect(testToForm({ language: '', language_level: 'B1' }).languageLevel).toBe('');
    expect(testToForm(null).shuffleQuestions).toBe(true);
    expect(testToForm(null).shuffleChoices).toBe(true);
    expect(lockedFields('active').has('language')).toBe(false);
    expect(lockedFields('completed').has('languageLevel')).toBe(true);
  });

  it('grade_levels: saralangan, takrorsiz butun sonlar; testToForm o‘qiydi; includeAccess=false da ham yuboriladi', () => {
    expect(formToPayload(valid({ gradeLevels: [7, 5, 7, 6] })).grade_levels).toEqual([5, 6, 7]);
    expect(formToPayload(valid({ gradeLevels: [4] }), { includeAccess: false }).grade_levels).toEqual([4]);
    expect(testToForm({ grade_levels: [9, 5] }).gradeLevels).toEqual([5, 9]);
    expect(testToForm({}).gradeLevels).toEqual([]);
    expect(lockedFields('completed').has('gradeLevels')).toBe(true);
    expect(lockedFields('active').has('gradeLevels')).toBe(false);
    expect(lockedFields('draft').has('gradeLevels')).toBe(false);
  });

  it('payload: access=classes -> assigned_classes (son); code -> yuborilmaydi; includeAccess=false -> umuman yo‘q', () => {
    const classes = formToPayload(valid({ access: 'classes', classIds: ['4', '7'] }));
    expect(classes.access).toBe('classes');
    expect(classes.assigned_classes).toEqual([4, 7]);
    const code = formToPayload(valid({ access: 'code', classIds: ['4'] }));
    expect(code.access).toBe('code');
    expect(code).not.toHaveProperty('assigned_classes');
    const edit = formToPayload(valid({ access: 'classes', classIds: ['4'] }), { includeAccess: false });
    expect(edit).not.toHaveProperty('access');
    expect(edit).not.toHaveProperty('assigned_classes');
  });

  it('validatsiya: classes va sinf yo‘q -> classIds xatosi; testToForm access/classIds', () => {
    expect(validateTestForm(valid({ access: 'classes', classIds: [] })).classIds).toBeTruthy();
    expect(validateTestForm(valid({ access: 'classes', classIds: ['1'] })).classIds).toBeUndefined();
    expect(validateTestForm(valid({ access: 'code' })).classIds).toBeUndefined();
    const f = testToForm({ access: 'classes', assigned_classes: [3, 5] });
    expect(f.access).toBe('classes');
    expect(f.classIds).toEqual(['3', '5']);
    expect(testToForm({}).access).toBe('code');
  });

  it('attemptsValue: tezkor, cheksiz (0), maxsus', () => {
    expect(attemptsValue(valid({ attemptsMode: '3' }))).toBe(3);
    expect(attemptsValue(valid({ attemptsMode: 'unlimited' }))).toBe(0);
    expect(attemptsValue(valid({ attemptsMode: 'custom', attemptsCustom: '12' }))).toBe(12);
  });

  it.each([[0, 'unlimited'], [1, '1'], [3, '3'], [4, 'custom'], [100, 'custom']])('attemptsToMode(%s) -> %s', (n, mode) => {
    expect(attemptsToMode(n).attemptsMode).toBe(mode);
  });

  it('testToForm: backend testi -> forma (0 = cheksiz)', () => {
    const f = testToForm({
      title: 'T', description: '', subject: 7, duration_minutes: 90, difficulty: 'hard', max_attempts: 0,
      show_results: 'correct_answers', shuffle_questions: true, shuffle_choices: false,
    });
    expect(f).toMatchObject({ subject: '7', duration: '90', attemptsMode: 'unlimited', showResults: 'correct_answers', shuffleQuestions: true });
  });
});

describe('lockedFields', () => {
  it('require_fullscreen: active va completed da qulflangan, draft da ochiq; default false', () => {
    expect(EMPTY_TEST_FORM.requireFullscreen).toBe(false);
    expect(lockedFields('draft').has('requireFullscreen')).toBe(false);
    expect(lockedFields('active').has('requireFullscreen')).toBe(true);
    expect(lockedFields('completed').has('requireFullscreen')).toBe(true);
  });
  it('draft: hech narsa qulflanmagan', () => {
    expect(lockedFields('draft').size).toBe(0);
  });
  it('active: backend LOCKED_WHEN_NOT_DRAFT, nom/tavsif/natija ochiq', () => {
    const s = lockedFields('active');
    ['subject', 'duration', 'difficulty', 'attemptsMode', 'attemptsCustom', 'shuffleQuestions', 'shuffleChoices'].forEach((k) => expect(s.has(k)).toBe(true));
    ['title', 'description', 'showResults'].forEach((k) => expect(s.has(k)).toBe(false));
  });
  it('completed: hammasi qulflangan', () => {
    const s = lockedFields('completed');
    Object.keys(EMPTY_TEST_FORM).forEach((k) => expect(s.has(k)).toBe(true));
  });
});
