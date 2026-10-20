import { describe, expect, it } from 'vitest';
import {
  MAX_BATCH,
  USERNAME_MAX,
  accessLabel,
  assignPayload,
  assignedClassNames,
  classNamesText,
  parseUsernames,
  pickAccessError,
  sameIds,
  testsOfClass,
  validateAccess,
} from './classes';
import { KIND_ASSIGNED, KIND_CLASS_ADDED, linkLabel } from './notifications';

describe('parseUsernames', () => {
  it('yangi qator, vergul, nuqtali vergul, probel va tab bo‘yicha ajratadi', () => {
    const r = parseUsernames('ali\nvali, soli;  hasan\thusan\r\nzafar');
    expect(r.names).toEqual(['ali', 'vali', 'soli', 'hasan', 'husan', 'zafar']);
    expect(r.duplicates).toBe(0);
  });

  it('bo‘sh qatorlar, ortiqcha ajratgichlar va bosh "@" tozalanadi', () => {
    expect(parseUsernames('\n\n @ali ,, @@vali ;\n').names).toEqual(['ali', 'vali']);
    expect(parseUsernames('').names).toEqual([]);
    expect(parseUsernames(null).names).toEqual([]);
  });

  it('takrorlar (katta-kichik harfsiz) bitta qoladi va soni hisoblanadi', () => {
    const r = parseUsernames('Ali ali ALI vali');
    expect(r.names).toEqual(['Ali', 'vali']);
    expect(r.duplicates).toBe(2);
  });

  it('limit: 500 dan ortiq -> overLimit; aynan 500 — yaroqli', () => {
    const make = (n) => Array.from({ length: n }, (_, i) => `u${i}`).join('\n');
    expect(parseUsernames(make(MAX_BATCH)).overLimit).toBe(false);
    expect(parseUsernames(make(MAX_BATCH + 1)).overLimit).toBe(true);
    expect(parseUsernames(make(3), 2).overLimit).toBe(true);
  });

  it('juda uzun username yuborilmaydi (tooLong)', () => {
    const long = 'x'.repeat(USERNAME_MAX + 1);
    const r = parseUsernames(`ali ${long}`);
    expect(r.names).toEqual(['ali']);
    expect(r.tooLong).toEqual([long]);
  });
});

describe('tayinlash yordamchilari', () => {
  it('validateAccess: classes + sinf yo‘q -> xato; code — doim yaroqli', () => {
    expect(validateAccess('classes', [])).toMatch(/Kamida bitta sinf/);
    expect(validateAccess('classes', ['1'])).toBe('');
    expect(validateAccess('code', [])).toBe('');
  });

  it('assignPayload: code da class_ids YO‘Q, classes da sonlar', () => {
    expect(assignPayload('code', ['1'])).toEqual({ access: 'code' });
    expect(assignPayload('classes', ['1', '2'])).toEqual({ access: 'classes', class_ids: [1, 2] });
  });

  it('sameIds tartib va tur (son/matn) farqsiz taqqoslaydi', () => {
    expect(sameIds([1, 2], ['2', '1'])).toBe(true);
    expect(sameIds([1], [1, 2])).toBe(false);
    expect(sameIds(undefined, [])).toBe(true);
  });

  it('testsOfClass: assigned_classes_info bo‘yicha mijoz filtri', () => {
    const tests = [
      { id: 1, assigned_classes_info: [{ id: 3, name: '9-A' }] },
      { id: 2, assigned_classes_info: [{ id: 4, name: '9-B' }] },
      { id: 3 },
    ];
    expect(testsOfClass(tests, '3').map((t) => t.id)).toEqual([1]);
    expect(testsOfClass(undefined, 1)).toEqual([]);
  });

  it('yorliqlar: accessLabel, assignedClassNames, classNamesText (qisqartirish)', () => {
    const t = { access: 'classes', assigned_classes_info: ['A', 'B', 'C', 'D', 'E'].map((name, id) => ({ id, name })) };
    expect(accessLabel(t)).toBe('Sinflar');
    expect(accessLabel({ access: 'code' })).toBe('Kod bilan');
    expect(assignedClassNames({})).toEqual([]);
    expect(classNamesText(t, 3)).toBe('A, B, C va yana 2 ta');
    expect(classNamesText({ assigned_classes_info: [{ id: 1, name: '9-A' }] })).toBe('9-A');
  });

  it('pickAccessError: assigned_classes | class_ids | access', () => {
    expect(pickAccessError({ assigned_classes: 'x' })).toBe('x');
    expect(pickAccessError({ class_ids: 'y' })).toBe('y');
    expect(pickAccessError({})).toBe('');
  });
});

describe('bildirishnoma yangi turlari', () => {
  it('havola yorlig‘i', () => {
    expect(linkLabel(KIND_ASSIGNED)).toBe('Testni ochish');
    expect(linkLabel(KIND_CLASS_ADDED)).toBe('Bosh sahifa');
  });
});
