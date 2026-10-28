import { describe, expect, it } from 'vitest';
import { setLanguage } from '../i18n/core';
import { cellPercent, classCertificateErrorMessage, scoreTone, summaryCsvFileName, summaryErrorMessage, summaryHeading, summaryToCsv, tieStudentIds } from './classSummary';
import { apiError } from '../test/renderPage';

const SUMMARY = {
  class: { id: 4, name: '1-blue' },
  title: '1-chorak 8-hafta',
  columns: [
    { test_id: 1, subject: 'Matematika', title: 'Mat', max_points: 50 },
    { test_id: 2, subject: 'Ona tili', title: 'Ona', max_points: 25.5 },
  ],
  rows: [
    { rank: 1, student: { id: 1, full_name: 'Aliyev Vali' }, scores: [45, 20.5], total: 65.5, percent: 86 },
    { rank: 2, student: { id: 2, full_name: '=SUM(A1)' }, scores: [30, null], total: 30, percent: 39 },
  ],
  efficiency: [75, 40],
  max_total: 75.5,
};

describe('scoreTone / cellPercent', () => {
  it.each([
    [100, 'high'],
    [80, 'high'],
    [79.9, 'mid'],
    [60, 'mid'],
    [59.9, 'neutral'],
    [50, 'neutral'],
    [49.9, 'low'],
    [0, 'low'],
    [null, null],
    [NaN, null],
  ])('%s -> %s', (p, tone) => {
    expect(scoreTone(p)).toBe(tone);
  });

  it('cellPercent: ball/maksimal; ball yo\'q yoki maksimal 0 -> null', () => {
    expect(cellPercent(45, 50)).toBe(90);
    expect(cellPercent(0, 50)).toBe(0);
    expect(cellPercent(null, 50)).toBeNull();
    expect(cellPercent(5, 0)).toBeNull();
  });
});

describe('summaryHeading', () => {
  it('"<sinf> — <sarlavha>"; sarlavha yo\'q yoki sinf nomiga teng bo\'lsa faqat sinf', () => {
    expect(summaryHeading({ class: { name: '1-blue' }, title: '1-chorak 8-hafta' })).toBe('1-blue — 1-chorak 8-hafta');
    expect(summaryHeading({ class: { name: '1-blue' }, title: '1-blue' })).toBe('1-blue');
    expect(summaryHeading({ class: { name: '1-blue' }, title: '  ' })).toBe('1-blue');
  });
});

describe('summaryToCsv', () => {
  it("sarlavha, ustunlar, qatorlar, topshirilmagan katak bo'sh, samaradorlik qatori; formula belgisi neytrallanadi", () => {
    const lines = summaryToCsv({ ...SUMMARY, title: '1-chorak' }).split('\r\n');
    expect(lines[0]).toBe('1-blue — 1-chorak');
    expect(lines[1]).toBe('№,F.I.O,Matematika (50),Ona tili (25.5),Umumiy,%');
    expect(lines[2]).toBe('1,Aliyev Vali,45,20.5,65.5,86');
    expect(lines[3]).toBe("2,'=SUM(A1),30,,30,39");
    expect(lines[4]).toBe('Samaradorlik (%),,75,40,,');
    expect(lines.at(-1)).toBe('');
  });

  it('vergul/qo\'shtirnoq bor katak qo\'shtirnoqqa olinadi', () => {
    const csv = summaryToCsv({ ...SUMMARY, rows: [{ ...SUMMARY.rows[0], student: { id: 1, full_name: 'Aliyev, "Vali"' } }] });
    expect(csv).toContain('"Aliyev, ""Vali"""');
  });

  it('ruscha sarlavhalar tilga mos', async () => {
    await setLanguage('ru', { persist: false });
    try {
      expect(summaryToCsv(SUMMARY).split('\r\n')[1]).toBe('№,Ф.И.О.,Matematika (50),Ona tili (25.5),Всего,%');
    } finally {
      await setLanguage('uz', { persist: false });
    }
  });

  it('fayl nomi xavfsiz', () => {
    expect(summaryCsvFileName({ class: { name: '9-A / "x"' } }, new Date('2026-03-04T10:00:00Z'))).toBe('jamlama-9-A-x-2026-03-04.csv');
  });
});

describe('xato matnlari', () => {
  it('multiple_tests_per_subject: fan nomi bilan', () => {
    const msg = summaryErrorMessage(apiError(400, { detail: 'x', code: 'multiple_tests_per_subject', subject: 'Fizika', test_ids: [1, 2] }));
    expect(msg).toContain('«Fizika»');
    expect(msg).toMatch(/bittadan/);
  });

  it.each([
    ['no_tests', /yakunlangan test yo'q/],
    ['invalid_tests', /noto'g'ri/],
    ['test_not_in_class', /biriktirilmagan/],
  ])('%s', (code, re) => {
    expect(summaryErrorMessage(apiError(400, { detail: 'x', code }))).toMatch(re);
  });

  it('kodsiz 404 — begona sinf', () => {
    expect(summaryErrorMessage(apiError(404, { detail: 'Not found.' }))).toMatch(/mavjud emas/);
  });

  it('sertifikat kodlari', () => {
    expect(classCertificateErrorMessage(apiError(409, { detail: 'x', code: 'certificate_not_eligible' }))).toMatch(/natija topshirmagan/);
    expect(classCertificateErrorMessage(apiError(400, { detail: 'x', code: 'student_not_first' }))).toMatch(/1-o'rin egasi emas/);
    expect(classCertificateErrorMessage(apiError(409, { detail: 'x', code: 'tie_for_first', first_place_student_ids: [1, 2] }))).toMatch(/bir nechta/);
  });

  it('tieStudentIds: faqat 409 tie_for_first', () => {
    expect(tieStudentIds(apiError(409, { code: 'tie_for_first', first_place_student_ids: [3, 4] }))).toEqual([3, 4]);
    expect(tieStudentIds(apiError(409, { code: 'certificate_not_eligible' }))).toBeNull();
    expect(tieStudentIds(apiError(400, { code: 'tie_for_first' }))).toBeNull();
  });
});
