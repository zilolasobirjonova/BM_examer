import { Children, Fragment, createContext, createElement } from 'react';
import { getLanguage, setLanguage, translate, translateParts } from './core';

/** tx('kalit', { link: <Link/> }) -> React tugunlari (Fragment): {link} o'rniga element qo'yiladi. */
export function renderParts(key, params, lang) {
  const parts = translateParts(key, params, lang);
  return createElement(Fragment, null, ...Children.toArray(parts));
}

export function makeApi(lang) {
  return {
    lang,
    t: (key, params) => translate(key, params, lang),
    tx: (key, params) => renderParts(key, params, lang),
    setLanguage,
  };
}

// Provider'siz (yalang'och render) ham ishlaydi: joriy global tilni chaqiruv vaqtida o'qiydi (til o'zgarganda qayta renderlanmaydi).
const fallbackApi = {
  get lang() {
    return getLanguage();
  },
  t: (key, params) => translate(key, params),
  tx: (key, params) => renderParts(key, params),
  setLanguage,
};

export const I18nContext = createContext(fallbackApi);
