import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { registerDictionary, resolveTemplate, setLanguage, translate, translateParts } from './core';
import { I18nProvider, useI18n } from './index';

// Alohida fayl: haqiqiy lug'atlar o'rniga sinov lug'atlari ro'yxatdan o'tkaziladi (modul holati fayl bo'yicha ajratilgan).
registerDictionary('uz', { x: { both: 'UZ both', onlyUz: 'UZ only', plural_one: 'UZ one', plural_other: 'UZ other' } });
registerDictionary('en', { x: { both: 'EN both', plural_one: 'EN one', plural_other: 'EN others' } });

describe("fallback zanjiri: tanlangan til -> uz -> kalit", () => {
  it('tanlangan tilda bor -> o‘sha; yo‘q -> uz matni; ikkalasida yo‘q -> kalit nomi', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await setLanguage('en', { persist: false });
    expect(translate('x.both')).toBe('EN both');
    expect(translate('x.onlyUz')).toBe('UZ only');
    expect(translate('x.nowhere')).toBe('x.nowhere');
    expect(warn).toHaveBeenCalled();
    await setLanguage('uz', { persist: false });
    warn.mockRestore();
  });

  it("ko'plik: _other ga tushadi, tanlangan tilda yo'q bo'lsa uz ko'pligi", async () => {
    await setLanguage('en', { persist: false });
    expect(translate('x.plural', { count: 1 })).toBe('EN one');
    expect(translate('x.plural', { count: 3 })).toBe('EN others');
    await setLanguage('uz', { persist: false });
  });

  it('translateParts / tx: element qiymatlari bo‘laklar orasida qoladi', async () => {
    registerDictionary('uz', { y: { link: 'Salom {name}, {link} bosing.' } });
    const parts = translateParts('y.link', { name: 'Ali', link: { marker: true } });
    expect(parts).toEqual(['Salom Ali, ', { marker: true }, ' bosing.']);
    expect(resolveTemplate('y.link')).toBe('Salom {name}, {link} bosing.');

    function C() {
      const { tx } = useI18n();
      return <p>{tx('y.link', { name: 'Ali', link: <a href="/x">havola</a> })}</p>;
    }
    render(
      <I18nProvider>
        <C />
      </I18nProvider>,
    );
    expect(screen.getByRole('link', { name: 'havola' })).toHaveAttribute('href', '/x');
    expect(screen.getByText(/Salom Ali,/)).toBeInTheDocument();
  });
});
