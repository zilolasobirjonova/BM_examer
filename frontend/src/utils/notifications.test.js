import { describe, expect, it } from 'vitest';
import { badgeText, isExamPath, linkLabel, safeNotificationLink } from './notifications';

describe('safeNotificationLink (open redirect / XSS himoyasi)', () => {
  it('ichki yo‘llarni o‘tkazadi', () => {
    expect(safeNotificationLink('/teacher')).toBe('/teacher');
    expect(safeNotificationLink('/student/results/12')).toBe('/student/results/12');
    expect(safeNotificationLink('/profile?x=1#a')).toBe('/profile?x=1#a');
  });
  it.each([
    ['//evil.com'],
    ['///evil.com'],
    ['http://x'],
    ['https://evil.com/a'],
    ['javascript:alert(1)'],
    ['JaVaScRiPt:alert(1)'],
    ['data:text/html,<b>'],
    ['\\\\evil'],
    ['/\\evil.com'],
    ['/\t/evil.com'],
    ['/\n/evil.com'],
    ['/ /evil.com'],
    ['teacher'],
    [''],
    [null],
    [undefined],
    [42],
  ])('rad etadi: %j', (value) => {
    expect(safeNotificationLink(value)).toBeNull();
  });
});

describe('yordamchilar', () => {
  it('badgeText: 99+ chegarasi', () => {
    expect(badgeText(0)).toBe('0');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
    expect(badgeText(1234)).toBe('99+');
  });
  it('isExamPath', () => {
    expect(isExamPath('/student/take/5')).toBe(true);
    expect(isExamPath('/student/take')).toBe(true);
    expect(isExamPath('/student/tests/5')).toBe(false);
    expect(isExamPath('/student/takeaway')).toBe(false);
    expect(isExamPath('/notifications')).toBe(false);
  });
  it('linkLabel', () => {
    expect(linkLabel('teacher_request_approved')).toBe("Panelga o'tish");
    expect(linkLabel('teacher_request_rejected')).toBe("Profilga o'tish");
    expect(linkLabel('answers_revealed')).toBe("Natijani ko'rish");
    expect(linkLabel('teacher_request_new')).toBe("So'rovni ko'rish");
    expect(linkLabel('boshqa')).toBe('Ochish');
  });
  it('adminga yuboriladigan so‘rov havolasi xavfsiz (filtr bilan ochiladi)', () => {
    expect(safeNotificationLink('/admin/users?teacher_request=pending')).toBe('/admin/users?teacher_request=pending');
  });
});
