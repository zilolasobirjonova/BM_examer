import { describe, expect, it } from 'vitest';
import { GRADES, formatGrade, formatGrades, gradeOptions, gradesOrAll, parseGrade, submitReasonInfo } from './grades';

describe('formatGrades', () => {
  it('bo‘sh / yaroqsiz -> hech narsa', () => {
    expect(formatGrades([])).toBe('');
    expect(formatGrades(undefined)).toBe('');
    expect(formatGrades(null)).toBe('');
    expect(formatGrades([0, 12, 'x', null])).toBe('');
  });
  it('bitta daraja', () => {
    expect(formatGrades([5])).toBe('5-sinf');
  });
  it('ketma-ket darajalar oraliq (en dash)', () => {
    expect(formatGrades([5, 6, 7])).toBe('5–7-sinflar');
    expect(formatGrades([5, 6])).toBe('5–6-sinflar');
    expect(formatGrades(GRADES)).toBe('1–11-sinflar');
  });
  it('ketma-ket bo‘lmaganlar vergul bilan', () => {
    expect(formatGrades([5, 7])).toBe('5, 7-sinflar');
    expect(formatGrades([1, 2, 3, 5, 7, 8])).toBe('1–3, 5, 7–8-sinflar');
  });
  it('saralaydi, takrorni va satr raqamni to‘g‘ri qayta ishlaydi', () => {
    expect(formatGrades([7, 5, 6, 6])).toBe('5–7-sinflar');
    expect(formatGrades(['9', 10])).toBe('9–10-sinflar');
  });
});

describe('boshqa yordamchilar', () => {
  it('parseGrade / formatGrade', () => {
    expect(parseGrade('5')).toBe(5);
    expect(parseGrade(11)).toBe(11);
    expect(parseGrade('')).toBeNull();
    expect(parseGrade(null)).toBeNull();
    expect(parseGrade(0)).toBeNull();
    expect(parseGrade(12)).toBeNull();
    expect(parseGrade('5.5')).toBeNull();
    expect(formatGrade(3)).toBe('3-sinf');
    expect(formatGrade(null)).toBe('');
  });
  it('gradeOptions: 1..11 (+ bo‘sh variant)', () => {
    const opts = gradeOptions('Barchasi');
    expect(opts[0]).toEqual({ value: '', label: 'Barchasi' });
    expect(opts).toHaveLength(12);
    expect(opts[11]).toEqual({ value: '11', label: '11-sinf' });
    expect(gradeOptions()).toHaveLength(11);
  });
  it('gradesOrAll', () => {
    expect(gradesOrAll([])).toBe('Barcha sinflar');
    expect(gradesOrAll([4, 5])).toBe('4–5-sinflar');
  });
  it('submitReasonInfo: sabablar, bo‘sh -> null, noma‘lum -> "Test yakunlandi"', () => {
    expect(submitReasonInfo('manual').label).toBe("Qo'lda");
    expect(submitReasonInfo('timeout').label).toBe('Vaqt tugadi');
    expect(submitReasonInfo('leave_limit')).toMatchObject({ label: 'Oynadan chiqdi (avto)', warn: true });
    expect(submitReasonInfo('test_closed').label).toBe('Test yakunlandi');
    expect(submitReasonInfo('')).toBeNull();
    expect(submitReasonInfo(undefined)).toBeNull();
    expect(submitReasonInfo('something_new').label).toBe('Test yakunlandi');
  });
});
