import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_LEVELS,
  formatLanguage,
  isOlympiad,
  languageLevelOptions,
  languageName,
  languageOptions,
  parseLanguage,
  parseLanguageLevel,
  userLevelFor,
} from './languageLevels';

describe('languageLevels', () => {
  it('daraja ro‘yxati backend tartibida', () => {
    expect(LANGUAGE_LEVELS).toEqual(['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']);
  });
  it('til nomlari', () => {
    expect(languageName('en')).toBe('Ingliz tili');
    expect(languageName('ru')).toBe('Rus tili');
    expect(languageName('')).toBe('');
    expect(languageName('de')).toBe('');
  });
  it('formatLanguage', () => {
    expect(formatLanguage('en', 'B1')).toBe('Ingliz tili · B1');
    expect(formatLanguage('ru', 'A2+')).toBe('Rus tili · A2+');
    expect(formatLanguage('en', '')).toBe('Ingliz tili');
    expect(formatLanguage('', 'B1')).toBe('');
  });
  it('parse', () => {
    expect(parseLanguageLevel('B1+')).toBe('B1+');
    expect(parseLanguageLevel('b1')).toBe('');
    expect(parseLanguageLevel(null)).toBe('');
    expect(parseLanguage('ru')).toBe('ru');
    expect(parseLanguage('xx')).toBe('');
  });
  it('select variantlari', () => {
    const opts = languageLevelOptions();
    expect(opts).toHaveLength(10);
    expect(opts[0]).toEqual({ value: '', label: 'Tanlanmagan' });
    expect(languageOptions().map((o) => o.value)).toEqual(['', 'en', 'ru']);
  });
  it('userLevelFor: test tiliga mos daraja', () => {
    const s = { english_level: 'B1', russian_level: 'A2' };
    expect(userLevelFor(s, 'en')).toBe('B1');
    expect(userLevelFor(s, 'ru')).toBe('A2');
    expect(userLevelFor(s, '')).toBe('');
    expect(userLevelFor(null, 'en')).toBe('');
  });
  it('isOlympiad: nomi "Olimpiada" bilan boshlansa', () => {
    expect(isOlympiad({ title: 'Olimpiada: Matematika (5-sinf)' })).toBe(true);
    expect(isOlympiad({ title: 'Algebra: Olimpiada' })).toBe(false);
    expect(isOlympiad({})).toBe(false);
  });
});
