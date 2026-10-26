import { describe, expect, it } from 'vitest';
import { getContacts, parseEmail, parsePhone, parseTelegram } from './contact';

describe('parseTelegram', () => {
  it.each([
    ['@bm_examer', '@bm_examer', 'https://t.me/bm_examer'],
    ['bm_examer', '@bm_examer', 'https://t.me/bm_examer'],
    ['https://t.me/bm_examer', '@bm_examer', 'https://t.me/bm_examer'],
    ['t.me/bm_examer/', '@bm_examer', 'https://t.me/bm_examer'],
    ['  @BM_Examer  ', '@BM_Examer', 'https://t.me/BM_Examer'],
  ])('%j', (input, label, href) => {
    expect(parseTelegram(input)).toEqual({ label, href });
  });
  it.each(['', '   ', undefined, null, '@ab', 'javascript:alert(1)', 'https://evil.com/x', '@bad name', '1abcde', '@a-b-c-d'])('yaroqsiz %j -> null', (v) => {
    expect(parseTelegram(v)).toBeNull();
  });
});

describe('parseEmail', () => {
  it('yaroqli', () => expect(parseEmail(' info@example.uz ')).toEqual({ label: 'info@example.uz', href: 'mailto:info@example.uz' }));
  it.each(['', 'abc', 'a@b', 'a b@c.uz', 'a@b.uz?subject=x y', '<a@b.uz>', 'javascript:alert(1)@x.uz', undefined])('yaroqsiz %j -> null', (v) => {
    expect(parseEmail(v)).toBeNull();
  });
});

describe('parsePhone', () => {
  it('yaroqli: tel: havola faqat raqam va +', () => {
    expect(parsePhone('+998 90 123-45-67')).toEqual({ label: '+998 90 123-45-67', href: 'tel:+998901234567' });
  });
  it.each(['', '123', 'abcdefgh', 'tel:+99890123456', '+998 90 123 45 67 ext 12', 'javascript:1', undefined])('yaroqsiz %j -> null', (v) => {
    expect(parsePhone(v)).toBeNull();
  });
});

describe('getContacts', () => {
  it('env berilmasa hech narsa yo\'q (soxta kontakt yo\'q)', () => {
    expect(getContacts({})).toEqual({ telegram: null, email: null, phone: null, any: false });
    expect(getContacts(undefined).any).toBe(false);
  });
  it('faqat berilgan va yaroqli kanallar', () => {
    const c = getContacts({ VITE_CONTACT_TELEGRAM: '@bm_examer', VITE_CONTACT_EMAIL: 'bad', VITE_CONTACT_PHONE: '' });
    expect(c.telegram.href).toBe('https://t.me/bm_examer');
    expect(c.email).toBeNull();
    expect(c.phone).toBeNull();
    expect(c.any).toBe(true);
  });
});
