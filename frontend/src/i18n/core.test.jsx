import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LANG,
  I18nProvider,
  STORAGE_KEY,
  detectLanguage,
  getLanguage,
  initI18n,
  matchLanguageTag,
  setLanguage,
  translate,
  useI18n,
} from './index';
import { startCrossTabSync } from './core';

function setNavigator(languages, language = languages[0]) {
  Object.defineProperty(window.navigator, 'languages', { value: languages, configurable: true });
  Object.defineProperty(window.navigator, 'language', { value: language, configurable: true });
}

beforeEach(() => {
  localStorage.clear();
  setNavigator(['uz-UZ', 'uz']);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await setLanguage('uz', { persist: false });
  setNavigator(['uz-UZ', 'uz']);
});

describe('t(): interpolatsiya', () => {
  it('{nom} qiymatlari qo‘yiladi; berilmagan joy o‘z holicha qoladi', () => {
    expect(translate('auth.password.tooShort', { min: 8 })).toBe("Yangi parol kamida 8 ta belgidan iborat bo'lishi kerak.");
    expect(translate('auth.password.tooShort')).toContain('{min}');
    expect(translate('auth.login.welcome', { name: 'Ali' })).toBe('Xush kelibsiz, Ali!');
  });

  it('0 va bo‘sh satr qiymatlari ham qo‘yiladi (undefined/null emas)', () => {
    expect(translate('student.classes.studentsCount', { count: 0 })).toBe("0 ta o'quvchi");
    expect(translate('profile.registered', { date: '' })).toBe("Ro'yxatdan o'tgan: ");
  });
});

describe("t(): ko'plik (Intl.PluralRules)", () => {
  it.each([
    [1, '1 минуту назад'],
    [2, '2 минуты назад'],
    [5, '5 минут назад'],
    [11, '11 минут назад'],
    [21, '21 минуту назад'],
    [22, '22 минуты назад'],
  ])('ru: %i -> %s', async (n, text) => {
    await setLanguage('ru', { persist: false });
    expect(translate('format.relative.minutesAgo', { count: n })).toBe(text);
  });

  it.each([
    [1, '1 minute ago'],
    [2, '2 minutes ago'],
    [5, '5 minutes ago'],
    [11, '11 minutes ago'],
    [21, '21 minutes ago'],
    [22, '22 minutes ago'],
  ])('en: %i -> %s', async (n, text) => {
    await setLanguage('en', { persist: false });
    expect(translate('format.relative.minutesAgo', { count: n })).toBe(text);
  });

  it.each([1, 2, 5, 11, 21, 22])('uz: %i -> "N daqiqa oldin"', (n) => {
    expect(translate('format.relative.minutesAgo', { count: n })).toBe(`${n} daqiqa oldin`);
  });

  it('ball birligi (kasr son ham): ru 1 балл / 2 балла / 5 баллов / 1.5 балла', async () => {
    await setLanguage('ru', { persist: false });
    expect([1, 2, 5, 1.5].map((n) => translate('common.points.unit', { count: n }))).toEqual(['балл', 'балла', 'баллов', 'балла']);
  });
});

describe("t(): yo'q kalit", () => {
  it('kalit nomi qaytadi va dev rejimida console.warn BIR marta chiqadi', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(translate('nope.missing.keyA')).toBe('nope.missing.keyA');
    expect(translate('nope.missing.keyA')).toBe('nope.missing.keyA');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('nope.missing.keyA');
  });
});

describe('til aniqlash', () => {
  it('saqlangan tanlov (qo‘lda tanlangan til) ishlaydi', () => {
    setNavigator(['en-US', 'en']);
    localStorage.setItem(STORAGE_KEY, 'ru');
    expect(detectLanguage()).toBe('ru');
    localStorage.setItem(STORAGE_KEY, 'en');
    expect(detectLanguage()).toBe('en');
  });

  it("saqlangan yo'q: brauzer tili (ru/en/uz/boshqa) ATAYIN hisobga olinmaydi — har doim 'uz' (NFR-3)", () => {
    expect(DEFAULT_LANG).toBe('uz');
    for (const langs of [['ru-RU', 'ru'], ['en-GB', 'en'], ['en-US'], ['uz-Cyrl-UZ'], ['de-DE', 'ru'], ['de-DE', 'fr'], []]) {
      setNavigator(langs);
      expect(detectLanguage()).toBe('uz');
    }
  });

  it("noma'lum saqlangan qiymat e'tiborsiz -> 'uz' (brauzer tili ahamiyatsiz)", () => {
    localStorage.setItem(STORAGE_KEY, 'xx');
    setNavigator(['en-US']);
    expect(detectLanguage()).toBe('uz');
  });

  it("localStorage xato bersa yiqilmaydi -> 'uz'", () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setNavigator(['ru']);
    expect(detectLanguage()).toBe('uz');
  });

  it("setLanguage: xato storage tanlovni to'xtatmaydi; noma'lum til e'tiborsiz", async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await setLanguage('en');
    expect(getLanguage()).toBe('en');
    await setLanguage('xx');
    expect(getLanguage()).toBe('en');
  });

  it('matchLanguageTag', () => {
    expect(matchLanguageTag('RU-ru')).toBe('ru');
    expect(matchLanguageTag('en_US')).toBe('en');
    expect(matchLanguageTag('de')).toBeNull();
    expect(matchLanguageTag(undefined)).toBeNull();
  });

  it('initI18n: saqlangan tilni yuklaydi, <html lang> ni o‘rnatadi; saqlanmagan bo‘lsa brauzer tili ruscha bo‘lsa ham uz', async () => {
    setNavigator(['ru-RU']);
    await initI18n();
    expect(getLanguage()).toBe('uz');
    expect(document.documentElement.lang).toBe('uz');
    localStorage.setItem(STORAGE_KEY, 'ru');
    await initI18n();
    expect(getLanguage()).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(translate('auth.login.submit')).toBe('Войти');
  });
});

describe('<html lang> va saqlash', () => {
  it('setLanguage <html lang> ni yangilaydi va bm_lang ga yozadi', async () => {
    await setLanguage('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('ru');
    await setLanguage('en');
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('boshqa tab bilan sinxron (storage hodisasi)', () => {
  it("boshqa tabdagi tanlov shu tabga o'tadi va qayta yozilmaydi", async () => {
    const stop = startCrossTabSync();
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: 'ru' }));
    await waitFor(() => expect(getLanguage()).toBe('ru'));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(document.documentElement.lang).toBe('ru');
    // begona kalit va yaroqsiz qiymat e'tiborsiz
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'en' }));
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: 'zz' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(getLanguage()).toBe('ru');
    stop();
  });
});

describe('I18nProvider', () => {
  function Probe() {
    const { lang, t } = useI18n();
    return (
      <p>
        {lang}:{t('auth.login.submit')}
      </p>
    );
  }

  it("til almashganda iste'molchi qayta renderlanadi (sahifa qayta yuklanmaydi)", async () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByText('uz:Kirish')).toBeInTheDocument();
    await act(() => setLanguage('en', { persist: false }));
    expect(screen.getByText('en:Sign in')).toBeInTheDocument();
    await act(() => setLanguage('ru', { persist: false }));
    expect(screen.getByText('ru:Войти')).toBeInTheDocument();
  });

  it('Provider\'siz ham ishlaydi (joriy global til)', () => {
    render(<Probe />);
    expect(screen.getByText('uz:Kirish')).toBeInTheDocument();
  });
});
